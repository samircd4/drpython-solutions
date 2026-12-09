import logging
import uuid

from django.db.models import prefetch_related_objects
from django.http import Http404, HttpResponseForbidden
from django.shortcuts import get_object_or_404
from django.contrib.auth import get_user_model
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.permissions import IsStaffUser
from .models import ChatThread, ChatMessage, GuestChatSession, GuestChatMessage, SupportJoinRequest
from .services import (
    can_view_thread,
    create_client_message,
    create_guest_message,
    guest_message_data,
    mark_thread_read,
    post_message,
    staff_join,
    staff_resolve,
    support_request_data,
    support_thread_for,
)
from .media import attachment_response, check_signature
from .throttles import send_throttles
from .selectors import (
    chat_summary_annotations,
    direct_threads_for_staff,
    guest_summary_annotations,
    message_page,
    parse_page_params,
    peer_stats as build_peer_stats,
    team_stats as build_team_stats,
)
from .serializers import (
    MESSAGE_RELATED,
    AdminDirectThreadSerializer,
    ChatMessageSerializer,
    ChatThreadSerializer,
    GuestChatMessageSerializer,
    GuestChatSessionListSerializer,
    GuestChatSessionSerializer,
)

# Import your ClientProfile model here (adjust the app import path if needed)
from apps.users.models import ClientProfile, SellerProfile

User = get_user_model()
logger = logging.getLogger(__name__)

class AdminChatViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Staff view of client and seller threads: list, history (marks read), send, clear, delete.
    Read-only as a model viewset: threads are only started by sending a message.
    """
    permission_classes = [IsAuthenticated, IsStaffUser]
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    serializer_class = ChatThreadSerializer
    queryset = ChatThread.objects.all()

    def get_queryset(self):
        # Optimization: select_related client to fix N+1 query loops on rosters
        # Support threads only: client↔seller conversations aren't the team's to answer.
        return (
            ChatThread.objects.filter(kind=ChatThread.Kind.SUPPORT)
            .select_related('client')
            .annotate(**chat_summary_annotations('client_id'))
            .order_by('-updated_at')
        )

    def _find_client_user(self, pk_str):
        """The client or seller a thread belongs to, from a CLT- or SLR- profile id or a username."""
        client_user = None
        if pk_str.startswith(('CLT-', 'SLR-')):
            model = ClientProfile if pk_str.startswith('CLT-') else SellerProfile
            profile = model.objects.filter(pk=pk_str).select_related('user').first()
            if profile:
                client_user = profile.user
        if not client_user:
            client_user = User.objects.filter(username=pk_str).first()
        if not client_user:
            raise NotFound({"detail": f"No client or seller matches '{pk_str}'."})
        if client_user.is_staff:
            # Threads are between one client or seller and the staff as a group.
            raise ValidationError({"detail": "Staff accounts don't have a chat thread."})
        return client_user

    def _get_thread(self, pk, create=False):
        """
        The thread for `pk`: a numeric thread id, a CLT- client profile id or a username.
        With create=True a missing thread is started (only sending does this); otherwise
        it returns None, so reading or deleting never creates anything.
        """
        pk_str = str(pk).strip()
        if pk_str.isdigit():
            thread = ChatThread.objects.filter(pk=int(pk_str), kind=ChatThread.Kind.SUPPORT).first()
            if thread:
                return thread
        client_user = self._find_client_user(pk_str)
        return support_thread_for(client_user, create=create)

    def _get_thread_or_404(self, pk):
        thread = self._get_thread(pk)
        if thread is None:
            raise NotFound({"detail": "This conversation has no messages yet."})
        return thread

    @action(detail=True, methods=['get'])
    def messages(self, request, pk=None):
        """
        GET /admin/communications/{identifier_or_thread_id}/messages/
        Optional paging: ?limit=<1..100>&before=<message id> returns
        {"results": [...], "has_more": bool}; without limit, the whole history.
        """
        page = parse_page_params(request.query_params)
        thread = self._get_thread(pk)
        if thread is None:
            # No conversation yet: nothing to read, nothing created.
            return Response({'results': [], 'has_more': False} if page else [])
        messages = thread.messages.select_related(*MESSAGE_RELATED)

        # Staff opening the conversation read it: mark the member's messages read and
        # tell the member live (mark_thread_read broadcasts the receipt).
        mark_thread_read(thread, request.user)

        return Response(serialize_history(messages, page, request.user))

    @action(detail=True, methods=['delete'], url_path='clear_messages')
    def clear_messages(self, request, pk=None):
        """
        DELETE /admin/communications/{id}/clear_messages/
        Deletes all messages in a thread but keeps the thread itself.
        """
        thread = self._get_thread_or_404(pk)
        count, _ = thread.messages.all().delete()
        return Response({'cleared': count}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['delete'], url_path='delete_thread')
    def delete_thread(self, request, pk=None):
        """
        DELETE /admin/communications/{id}/delete_thread/
        Permanently deletes the chat thread and all its messages.
        """
        thread = self._get_thread_or_404(pk)
        thread.delete()
        return Response({'deleted': True}, status=status.HTTP_200_OK)


    @action(detail=True, methods=['get'], url_path='peer-stats')
    def peer_stats(self, request, pk=None):
        """
        GET /admin/communications/{thread_id_or_CLT-_or_SLR-_or_username}/peer-stats/
        The client's and/or seller's totals for the chat info card. Works before
        the first message (no thread needed) and never creates a thread.
        """
        pk_str = str(pk).strip()
        user = None
        if pk_str.isdigit():
            thread = (
                ChatThread.objects.select_related('client')
                .filter(pk=int(pk_str), kind=ChatThread.Kind.SUPPORT)
                .first()
            )
            if thread:
                user = thread.client
        if user is None:
            user = self._find_client_user(pk_str)
        return Response(build_peer_stats(user))

    @action(detail=True, methods=['post'])
    def send_message(self, request, pk=None):
        """
        POST /admin/communications/{identifier_or_thread_id}/send_message/
        Multipart: `text` and/or `attachment`, optional `reply_to` (a message id
        in this thread). Broadcast live to the thread.
        """
        thread = self._get_thread(pk, create=True)
        data = post_message(
            thread,
            request.user,  # the authenticated staff member
            request.data.get('text', ''),
            request.FILES.get('attachment'),
            request.data.get('reply_to'),
        )
        return Response(data, status=status.HTTP_201_CREATED)


class AdminDirectChatViewSet(viewsets.ViewSet):
    """
    Staff: client↔seller conversations, for disputes.

    GET  /admin/direct-conversations/[?needs_support=1]  → the conversations that have
         messages (each with its open `support` request, or null)
    GET  /admin/direct-conversations/{id}/messages/      → history (?limit=&before= pages it)
    POST /admin/direct-conversations/{id}/join/          → join a conversation whose client or
         seller asked for support
    POST /admin/direct-conversations/{id}/send_message/  → write in it, only while joined
    POST /admin/direct-conversations/{id}/resolve/       → close the request: read-only again

    Reading never marks anything read, and staff never clear or delete here. Without a
    joined support request staff can only read (services.sending_role refuses). Each
    history read is logged with the staff member's id.
    """
    permission_classes = [IsAuthenticated, IsStaffUser]
    authentication_classes = [JWTAuthentication, SessionAuthentication]

    def get_throttles(self):
        if self.action == 'send_message':
            return send_throttles(self.request)
        return super().get_throttles()

    def _thread(self, pk):
        if not str(pk).isdigit():
            raise NotFound({"detail": "Conversation not found."})
        return get_object_or_404(ChatThread, pk=int(pk), kind=ChatThread.Kind.DIRECT)

    def list(self, request):
        rows = direct_threads_for_staff()
        if request.query_params.get('needs_support') in ('1', 'true'):
            rows = rows.filter(
                support_requests__status__in=SupportJoinRequest.OPEN_STATUSES
            ).distinct()
        return Response(AdminDirectThreadSerializer(rows, many=True).data)

    @action(detail=True, methods=['get'])
    def messages(self, request, pk=None):
        thread = self._thread(pk)
        page = parse_page_params(request.query_params)
        logger.info("Staff user %s read direct conversation %s", request.user.pk, thread.pk)
        return Response(serialize_history(thread.messages.select_related(*MESSAGE_RELATED), page, request.user))

    @action(detail=True, methods=['post'])
    def join(self, request, pk=None):
        support = staff_join(self._thread(pk), request.user)
        return Response({"support": support_request_data(support)})

    @action(detail=True, methods=['post'])
    def resolve(self, request, pk=None):
        staff_resolve(self._thread(pk), request.user)
        return Response({"support": None})

    @action(detail=True, methods=['post'])
    def send_message(self, request, pk=None):
        """Multipart: `text` and/or `attachment`, optional `reply_to`. Refused (403) unless joined."""
        data = post_message(
            self._thread(pk),
            request.user,
            request.data.get('text', ''),
            request.FILES.get('attachment'),
            request.data.get('reply_to'),
        )
        return Response(data, status=status.HTTP_201_CREATED)


class ClientChatViewSet(viewsets.ViewSet):
    """
    The first client-facing chat endpoints (/client/communications/), scoped to the
    caller's own support thread. Kept for the current dashboard until it moves to
    /client/chat/ and /seller/chat/ (apps.chat.member_views).
    """
    permission_classes = [IsAuthenticated]
    authentication_classes = [JWTAuthentication, SessionAuthentication]

    def get_throttles(self):
        # Routed with explicit as_view() in urls.py, so @action throttle kwargs would be ignored.
        if self.action == 'send_message':
            return send_throttles(self.request)
        return []

    def _get_own_thread(self, user):
        """The caller's support thread, created on the fly (the current dashboard needs its id)."""
        return support_thread_for(user, create=True)

    @action(detail=False, methods=['get'], url_path='messages')
    def messages(self, request):
        """
        GET /client/communications/messages/
        Returns the message history for the caller's support thread (paged like the
        admin endpoint when ?limit= is given). Reading it marks nothing read: the
        unread badge and the site widget load it in the background. The open
        conversation marks messages read over the socket (read_receipt).
        """
        page = parse_page_params(request.query_params)
        thread = self._get_own_thread(request.user)
        msgs = thread.messages.select_related(*MESSAGE_RELATED)
        return Response(serialize_history(msgs, page, request.user))

    @action(detail=False, methods=['get'], url_path='team-stats')
    def team_stats(self, request):
        """
        GET /client/communications/team-stats/
        The caller's own totals with us (as buyer and/or seller) and the team's timezone.
        """
        return Response(build_team_stats(request.user))

    @action(detail=False, methods=['post'], url_path='send_message')
    def send_message(self, request):
        """
        POST /client/communications/send_message/
        Multipart: `text` and/or `attachment` (images, PDF, TXT, CSV, DOCX,
        XLSX, ZIP; max 10 MB), optional `reply_to` (a message id in the caller's
        thread). Always written to the caller's own thread.
        """
        data = create_client_message(
            request.user,
            request.data.get('text', ''),
            request.FILES.get('attachment'),
            request.data.get('reply_to'),
        )
        return Response(data, status=status.HTTP_201_CREATED)


def get_guest_session_or_404(pk):
    """A guest session by its UUID. A malformed id is a 404, not a database error."""
    try:
        session_id = uuid.UUID(str(pk))
    except ValueError:
        raise Http404
    return get_object_or_404(GuestChatSession, pk=session_id)


def serialize_history(messages, page, viewer):
    """
    The whole history (a list), or one page of it as {results, has_more}. File links
    are signed for `viewer`, the user making the request.
    """
    context = {'viewer_id': viewer.pk}
    if page is None:
        return ChatMessageSerializer(messages.order_by('created_at', 'id'), many=True, context=context).data
    limit, before = page
    rows, has_more = message_page(messages, limit, before)
    return {'results': ChatMessageSerializer(rows, many=True, context=context).data, 'has_more': has_more}


class GuestChatViewSet(viewsets.ViewSet):
    """
    Admin-facing endpoints for managing guest (unauthenticated) chat sessions.
    GET  /admin/guest-communications/              → list all guest sessions
    GET  /admin/guest-communications/{id}/         → single session + messages
    POST /admin/guest-communications/{id}/reply/   → admin sends a reply to a guest
    POST /admin/guest-communications/{id}/mark_read/ → mark all guest msgs as read
    """
    permission_classes = [IsAuthenticated, IsStaffUser]
    authentication_classes = [JWTAuthentication, SessionAuthentication]

    def list(self, request):
        # Summaries only (no messages): the open session loads its history from retrieve.
        sessions = GuestChatSession.objects.annotate(**guest_summary_annotations()).order_by('-updated_at')
        serializer = GuestChatSessionListSerializer(sessions, many=True)
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        session = get_guest_session_or_404(pk)
        # Mark as read when admin opens, then load the messages once for the response.
        session.messages.filter(from_guest=True, is_read=False).update(is_read=True)
        prefetch_related_objects([session], 'messages')

        # Broadcast read receipt to guest WebSocket group
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer
        channel_layer = get_channel_layer()
        if channel_layer:
            async_to_sync(channel_layer.group_send)(
                f"guest_{str(pk)}",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "read_receipt"
                    }
                }
            )

        serializer = GuestChatSessionSerializer(session)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def reply(self, request, pk=None):
        """Admin sends a reply to a guest session."""
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        session = get_guest_session_or_404(pk)
        text = request.data.get('text', '')
        msg = create_guest_message(session, text if isinstance(text, str) else '', from_guest=False)
        msg_data = guest_message_data(msg)

        # Push to guest's WebSocket group in real time
        channel_layer = get_channel_layer()
        if channel_layer:
            group_name = f"guest_{str(pk)}"
            async_to_sync(channel_layer.group_send)(
                group_name,
                {'type': 'chat_message', 'message': msg_data}
            )
            # Notify any admin watching guest list or this specific guest thread
            async_to_sync(channel_layer.group_send)(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "new_message",
                        "session_id": str(pk),
                        "session_name": session.name or "Guest",
                        "message": msg_data
                    }
                }
            )

        serializer = GuestChatMessageSerializer(msg)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        """Mark all guest messages in a session as read."""
        session = get_guest_session_or_404(pk)
        count = session.messages.filter(from_guest=True, is_read=False).update(is_read=True)
        return Response({'marked_read': count})

    def destroy(self, request, pk=None):
        """DELETE /admin/guest-communications/{id}/ — permanently delete a guest session and its messages."""
        session = get_guest_session_or_404(pk)
        session.delete()
        return Response({'deleted': True}, status=status.HTTP_200_OK)

class ChatAttachmentFileView(APIView):
    """
    GET /chat/files/<message_id>/?u=&exp=&sig=[&download=1]

    A chat attachment, through the signed link every message payload carries
    (apps.chat.media). The signature is the credential, so no cookie or token is
    read: <img> and <video> can load it. It must be genuine and unexpired, made for a
    user who is still active and can still open the conversation; otherwise 403.
    `download=1` asks for a download instead of showing the file inline.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, message_id):
        params = request.query_params
        user_id = params.get('u')
        if not check_signature(message_id, user_id, params.get('exp'), params.get('sig')):
            return HttpResponseForbidden("This file link is invalid or has expired.")
        message = (
            ChatMessage.objects.select_related('thread').filter(pk=message_id).exclude(attachment='').first()
        )
        viewer = User.objects.filter(pk=int(user_id), is_active=True).first()
        if message is None or not message.attachment:
            raise Http404
        if viewer is None or not can_view_thread(viewer, message.thread):
            return HttpResponseForbidden("You can't open this file.")
        try:
            return attachment_response(message, request, download=params.get('download') == '1')
        except FileNotFoundError:
            raise Http404
