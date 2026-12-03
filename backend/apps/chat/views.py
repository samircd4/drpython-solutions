import uuid

from django.db.models import prefetch_related_objects
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.contrib.auth import get_user_model
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.views import APIView
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.permissions import IsStaffUser
from .models import ChatThread, ChatMessage, GuestChatSession, GuestChatMessage
from .services import create_chat_message, create_client_message, create_guest_message, guest_message_data
from .selectors import (
    chat_summary_annotations,
    guest_summary_annotations,
    message_page,
    parse_page_params,
    peer_stats as build_peer_stats,
    team_stats as build_team_stats,
)
from .serializers import (
    MESSAGE_RELATED,
    ChatMessageSerializer,
    ChatThreadSerializer,
    GuestChatMessageSerializer,
    GuestChatSessionListSerializer,
    GuestChatSessionSerializer,
)

# Import your ClientProfile model here (adjust the app import path if needed)
from apps.users.models import ClientProfile, SellerProfile

User = get_user_model()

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
        return (
            ChatThread.objects.select_related('client')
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
            thread = ChatThread.objects.filter(pk=int(pk_str)).first()
            if thread:
                return thread
        client_user = self._find_client_user(pk_str)
        if create:
            thread, _ = ChatThread.objects.get_or_create(client=client_user)
            return thread
        return ChatThread.objects.filter(client=client_user).first()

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
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        page = parse_page_params(request.query_params)
        thread = self._get_thread(pk)
        if thread is None:
            # No conversation yet: nothing to read, nothing created.
            return Response({'results': [], 'has_more': False} if page else [])
        messages = thread.messages.select_related(*MESSAGE_RELATED)

        # Mark client messages as read when admin pulls thread logs
        updated = thread.messages.filter(is_read=False, sender__is_staff=False).update(is_read=True)

        # Notify the client in real time that their messages were read
        if updated:
            channel_layer = get_channel_layer()
            if channel_layer:
                group_name = f"chat_{thread.pk}"
                async_to_sync(channel_layer.group_send)(
                    group_name,
                    {
                        "type": "chat_event",
                        "event": {
                            "type": "read_receipt",
                            "is_staff": True
                        }
                    }
                )

        return Response(serialize_history(messages, page))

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
            thread = ChatThread.objects.select_related('client').filter(pk=int(pk_str)).first()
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
        data = create_chat_message(
            thread,
            request.user,  # the authenticated staff member
            request.data.get('text', ''),
            request.FILES.get('attachment'),
            request.data.get('reply_to'),
        )
        return Response(data, status=status.HTTP_201_CREATED)


class ClientChatViewSet(viewsets.ViewSet):
    """
    Client-facing chat endpoint. All access is strictly scoped to the
    authenticated user's own ChatThread — no cross-tenant access is possible.
    """
    permission_classes = [IsAuthenticated]
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    # Routed with explicit as_view() in urls.py, so @action throttle kwargs
    # would be ignored: throttle sends here instead.
    throttle_scope = 'chat_upload'

    def get_throttles(self):
        if self.action == 'send_message':
            return [ScopedRateThrottle()]
        return []

    def _get_own_thread(self, user):
        """
        Returns the ChatThread owned by the current user.
        Creates one on the fly if it doesn't exist (e.g. for legacy accounts
        that pre-date the automatic thread creation in UserRegisterSerializer).
        """
        thread, _ = ChatThread.objects.get_or_create(client=user)
        return thread

    @action(detail=False, methods=['get'], url_path='messages')
    def messages(self, request):
        """
        GET /client/communications/messages/
        Returns the message history for the logged-in client's thread (paged
        like the admin endpoint when ?limit= is given) and marks staff messages read.
        """
        page = parse_page_params(request.query_params)
        thread = self._get_own_thread(request.user)
        msgs = thread.messages.select_related(*MESSAGE_RELATED)

        # Mark inbound staff messages as read now that the client is viewing them
        data = serialize_history(msgs, page)
        thread.messages.filter(is_read=False, sender__is_staff=True).update(is_read=True)
        return Response(data)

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


def serialize_history(messages, page):
    """The whole history (a list), or one page of it as {results, has_more}."""
    if page is None:
        return ChatMessageSerializer(messages.order_by('created_at', 'id'), many=True).data
    limit, before = page
    rows, has_more = message_page(messages, limit, before)
    return {'results': ChatMessageSerializer(rows, many=True).data, 'has_more': has_more}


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