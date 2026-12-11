"""
Chat endpoints for clients and sellers (/client/chat/… and /seller/chat/…).

The same views serve both dashboard modes; `role` says which. A member sees their
support thread with the team (shared by both modes; each message records the mode it
was sent in) and their direct conversations on that side: a client with sellers, a
seller with clients. Only a client can start a direct conversation
(`POST /client/chat/sellers/{ref}/messages/`); sellers have no such endpoint and can
only answer. Reading history never marks anything read: `POST …/read/` does, when the
conversation is actually on screen.
"""
from django.db.models import Exists, OuterRef
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import NotFound
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.users.models import SellerProfile
from .models import ChatMessage, ChatThread
from .selectors import member_last_message, member_peer, member_thread_annotations, parse_page_params
from .serializers import MESSAGE_RELATED, MemberThreadSerializer, open_support_prefetch, sender_data
from . import services
from .throttles import send_throttles

Role = ChatMessage.Role


class IsChatMember(BasePermission):
    """A signed-in client or seller. Staff use the admin inbox; /seller/chat/ needs a seller profile."""

    message = "This conversation area is for clients and sellers."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated) or user.is_staff:
            return False
        return view.role != Role.SELLER or services.is_seller(user)


def _text(request):
    text = request.data.get("text", "")
    return text if isinstance(text, str) else ""


class MemberChatViewSet(ViewSet):
    role = None  # set by the subclasses: "client" or "seller"
    permission_classes = [IsAuthenticated, IsChatMember]
    authentication_classes = [JWTAuthentication, SessionAuthentication]

    def get_throttles(self):
        if self.request.method == "POST" and self.action in (
            "support_messages", "thread_messages", "seller_messages", "thread_support"
        ):
            return send_throttles(self.request)
        return []

    # ── helpers ──────────────────────────────────────────────────────────────
    def _threads(self):
        return services.member_threads(self.request.user, self.role)

    def _thread(self, pk):
        thread = self._threads().filter(pk=pk).first()
        if thread is None:
            raise NotFound("Conversation not found.")
        return thread

    def _send(self, request, thread):
        return services.post_message(
            thread,
            request.user,
            _text(request),
            request.FILES.get("attachment"),
            request.data.get("reply_to"),
            role=self.role,
        )

    # ── support thread ───────────────────────────────────────────────────────
    def support(self, request):
        """GET …/chat/support/ — the support thread's summary; nothing is created."""
        thread = (
            ChatThread.objects.filter(client=request.user, kind=ChatThread.Kind.SUPPORT)
            .annotate(**member_thread_annotations(request.user))
            .first()
        )
        return Response({
            "thread_id": thread.pk if thread else None,
            "unread_count": thread.unread_n if thread else 0,
            "last_message": member_last_message(thread, request.user) if thread else None,
            "staff_online": services.staff_online(),
        })

    def support_messages(self, request):
        """POST …/chat/support/messages/ — write to the team (the thread is created with the first message)."""
        thread = services.support_thread_for(request.user, create=True)
        message = self._send(request, thread)
        return Response({"thread_id": thread.pk, "message": message}, status=status.HTTP_201_CREATED)

    # ── direct conversations ─────────────────────────────────────────────────
    def threads(self, request):
        """GET …/chat/threads/ — direct conversations on this side that have at least one message."""
        rows = (
            self._threads()
            .filter(kind=ChatThread.Kind.DIRECT)
            .select_related("client", "seller", "seller__seller_profile")
            .prefetch_related(open_support_prefetch())
            .annotate(
                **member_thread_annotations(request.user),
                seller_public=Exists(SellerProfile.objects.public().filter(user_id=OuterRef("seller_id"))),
            )
            .filter(has_messages=True)
            .order_by("-updated_at")
        )
        return Response(MemberThreadSerializer(rows, many=True, context={"user": request.user}).data)

    def thread_messages(self, request, pk=None):
        """
        GET  …/chat/threads/{id}/messages/?limit=&before= — history (support or direct), read-only.
        POST …/chat/threads/{id}/messages/ — write: text and/or attachment, optional reply_to.
        """
        thread = self._thread(pk)
        if request.method == "POST":
            return Response(self._send(request, thread), status=status.HTTP_201_CREATED)
        from .views import serialize_history

        page = parse_page_params(request.query_params)
        return Response(serialize_history(thread.messages.select_related(*MESSAGE_RELATED), page, request.user))

    def thread_read(self, request, pk=None):
        """POST …/chat/threads/{id}/read/ — the conversation is on screen: mark the other side's messages read."""
        count = services.mark_thread_read(self._thread(pk), request.user)
        return Response({"marked_read": count})

    def thread_support(self, request, pk=None):
        """
        POST   …/chat/threads/{id}/support-request/ {reason?} — ask Dr Python Support to join
               this client↔seller conversation.
        DELETE …/chat/threads/{id}/support-request/ — withdraw it (only the asker, before staff join).
        Returns the conversation's `support` block (null once withdrawn).
        """
        thread = self._thread(pk)
        if request.method == "DELETE":
            services.cancel_support_request(thread, request.user)
            return Response({"support": None})
        support_request = services.request_support(thread, request.user, request.data.get("reason", ""))
        return Response({"support": services.support_request_data(support_request)}, status=status.HTTP_201_CREATED)

    def thread_peer(self, request, pk=None):
        """
        GET …/chat/threads/{id}/peer/ — beside a client↔seller conversation: the other side's
        profile and the orders between the two of them (open and past). Support threads have none.
        """
        thread = self._thread(pk)
        if thread.kind != ChatThread.Kind.DIRECT:
            raise NotFound("Conversation not found.")
        thread = ChatThread.objects.select_related("client", "seller").get(pk=thread.pk)
        return Response(member_peer(thread, self.role))

    # ── a client writing to a seller ─────────────────────────────────────────
    def _seller_card(self, profile, is_public):
        seller = profile.user
        return {
            "seller_id": profile.pk,
            "seller_slug": profile.slug if is_public else None,
            "user_id": seller.pk,
            "name": services.seller_display_name(seller),
            "avatar": sender_data(seller)["avatar"],
        }

    def seller(self, request, ref=None):
        """GET /client/chat/sellers/{SLR-id or slug}/ — who the seller is and the conversation with them, if any."""
        profile = services.contactable_seller(request.user, ref)
        thread = services.direct_thread(request.user, profile.user)
        is_public = SellerProfile.objects.public().filter(pk=profile.pk).exists()
        return Response({"seller": self._seller_card(profile, is_public), "thread_id": thread.pk if thread else None})

    def seller_messages(self, request, ref=None):
        """POST /client/chat/sellers/{SLR-id or slug}/messages/ — write to a seller, starting the conversation if needed."""
        thread, message = services.start_direct_message(
            request.user, ref, _text(request), request.FILES.get("attachment"), request.data.get("reply_to")
        )
        return Response({"thread_id": thread.pk, "message": message}, status=status.HTTP_201_CREATED)


class ClientChatThreadViewSet(MemberChatViewSet):
    role = Role.CLIENT


class SellerChatThreadViewSet(MemberChatViewSet):
    role = Role.SELLER
