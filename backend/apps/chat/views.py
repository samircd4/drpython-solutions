from django.shortcuts import get_object_or_404
from django.contrib.auth import get_user_model
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import ValidationError
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.permissions import IsStaffUser
from .models import ChatThread, ChatMessage, GuestChatSession, GuestChatMessage
from .serializers import ChatThreadSerializer, ChatMessageSerializer, GuestChatSessionSerializer, GuestChatMessageSerializer

# Import your ClientProfile model here (adjust the app import path if needed)
from apps.users.models import ClientProfile  

User = get_user_model()

class AdminChatViewSet(viewsets.ModelViewSet):
    """
    Admin control point for retrieving message threads, histories, and marking lines as read.
    """
    permission_classes = [IsAuthenticated, IsStaffUser]
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    serializer_class = ChatThreadSerializer
    queryset = ChatThread.objects.all()

    def get_queryset(self):
        # Optimization: select_related client to fix N+1 query loops on rosters
        return ChatThread.objects.select_related('client').all().order_by('-updated_at')

    def _get_or_create_thread(self, pk):
        """
        Safely identifies whether pk is a numeric thread ID or a string profile ID (e.g., 'CLT-002'),
        then returns or initializes the target conversation thread context.
        """
        thread = None
        pk_str = str(pk).strip()

        # 1. If pk is purely numeric, check if it's an existing ChatThread primary key
        if pk_str.isdigit():
            thread = ChatThread.objects.filter(pk=int(pk_str)).first()

        # 2. If no thread is found, match via ClientProfile or Username string identifiers
        if not thread:
            client_user = None

            # Check if it matches a ClientProfile custom ID (e.g., 'CLT-002')
            if pk_str.startswith('CLT-'):
                profile = ClientProfile.objects.filter(pk=pk_str).select_related('user').first()
                if profile:
                    client_user = profile.user
            
            # Fallback to standard username lookup if not a CLT prefix string
            if not client_user:
                client_user = User.objects.filter(username=pk_str).first()

            if not client_user:
                raise ValidationError({"detail": f"Client user matching identifier '{pk_str}' could not be identified."})
                
            thread, created = ChatThread.objects.get_or_create(client=client_user)

        return thread

    @action(detail=True, methods=['get'])
    def messages(self, request, pk=None):
        """
        GET /admin/communications/{identifier_or_thread_id}/messages/
        """
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        thread = self._get_or_create_thread(pk)
        messages = thread.messages.all().order_by('created_at')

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

        serializer = ChatMessageSerializer(messages, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['delete'], url_path='clear_messages')
    def clear_messages(self, request, pk=None):
        """
        DELETE /admin/communications/{id}/clear_messages/
        Deletes all messages in a thread but keeps the thread itself.
        """
        thread = self._get_or_create_thread(pk)
        count, _ = thread.messages.all().delete()
        return Response({'cleared': count}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['delete'], url_path='delete_thread')
    def delete_thread(self, request, pk=None):
        """
        DELETE /admin/communications/{id}/delete_thread/
        Permanently deletes the chat thread and all its messages.
        """
        thread = self._get_or_create_thread(pk)
        thread.delete()
        return Response({'deleted': True}, status=status.HTTP_200_OK)


    @action(detail=True, methods=['post'])
    def send_message(self, request, pk=None):
        """
        POST /admin/communications/{identifier_or_thread_id}/send_message/
        """
        thread = self._get_or_create_thread(pk)
        text = request.data.get('text', '').strip()
        attachment = request.FILES.get('attachment')

        if attachment:
            MAX_FILE_SIZE = 25 * 1024 * 1024
            if attachment.size > MAX_FILE_SIZE:
                return Response({"error": "File size exceeds maximum allowed limit of 25MB."}, status=status.HTTP_400_BAD_REQUEST)
            ext = attachment.name.split('.')[-1].lower() if '.' in attachment.name else ''
            if ext in {'exe', 'bat', 'cmd', 'sh', 'vbs', 'msi', 'php', 'cgi', 'pl'}:
                return Response({"error": f"Files with extension '.{ext}' are prohibited for security."}, status=status.HTTP_400_BAD_REQUEST)

        if not text and not attachment:
            return Response(
                {"error": "Cannot send empty message layout block"}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        message = ChatMessage.objects.create(
            thread=thread,
            sender=request.user,  # The authenticated Staff Administrator
            text=text,
            attachment=attachment
        )
        
        # Touch thread timestamp to shift it up the sidebar list view index
        thread.save()

        serializer = ChatMessageSerializer(message)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ClientChatViewSet(viewsets.ViewSet):
    """
    Client-facing chat endpoint. All access is strictly scoped to the
    authenticated user's own ChatThread — no cross-tenant access is possible.
    """
    permission_classes = [IsAuthenticated]
    authentication_classes = [JWTAuthentication, SessionAuthentication]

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
        Returns the full message history for the logged-in client's thread.
        Automatically marks all admin messages as read.
        """
        thread = self._get_own_thread(request.user)
        msgs = thread.messages.all().order_by('created_at')

        # Mark inbound staff messages as read now that the client is viewing them
        thread.messages.filter(is_read=False, sender__is_staff=True).update(is_read=True)

        serializer = ChatMessageSerializer(msgs, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['post'], url_path='send_message')
    def send_message(self, request):
        """
        POST /client/communications/send_message/
        Sends a new message from the client into their own thread.
        """
        thread = self._get_own_thread(request.user)
        text = request.data.get('text', '').strip()
        attachment = request.FILES.get('attachment')

        if attachment:
            MAX_FILE_SIZE = 25 * 1024 * 1024
            if attachment.size > MAX_FILE_SIZE:
                return Response({"error": "File size exceeds maximum allowed limit of 25MB."}, status=status.HTTP_400_BAD_REQUEST)
            ext = attachment.name.split('.')[-1].lower() if '.' in attachment.name else ''
            if ext in {'exe', 'bat', 'cmd', 'sh', 'vbs', 'msi', 'php', 'cgi', 'pl'}:
                return Response({"error": f"Files with extension '.{ext}' are prohibited for security."}, status=status.HTTP_400_BAD_REQUEST)

        if not text and not attachment:
            return Response(
                {"error": "Cannot send an empty message."},
                status=status.HTTP_400_BAD_REQUEST
            )

        message = ChatMessage.objects.create(
            thread=thread,
            sender=request.user,
            text=text,
            attachment=attachment,
        )
        # Touch thread timestamp
        thread.save()

        serializer = ChatMessageSerializer(message)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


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
        sessions = GuestChatSession.objects.prefetch_related('messages').all().order_by('-updated_at')
        serializer = GuestChatSessionSerializer(sessions, many=True)
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        session = get_object_or_404(GuestChatSession, pk=pk)
        # Mark as read when admin opens
        session.messages.filter(from_guest=True, is_read=False).update(is_read=True)
        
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

        session = get_object_or_404(GuestChatSession, pk=pk)
        text = request.data.get('text', '').strip()
        if not text:
            return Response({'error': 'Cannot send empty message.'}, status=status.HTTP_400_BAD_REQUEST)

        msg = GuestChatMessage.objects.create(session=session, text=text, from_guest=False)
        msg_data = {'id': msg.id, 'text': msg.text, 'from_guest': False, 'timestamp': msg.created_at.isoformat()}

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
        session = get_object_or_404(GuestChatSession, pk=pk)
        count = session.messages.filter(from_guest=True, is_read=False).update(is_read=True)
        return Response({'marked_read': count})

    def destroy(self, request, pk=None):
        """DELETE /admin/guest-communications/{id}/ — permanently delete a guest session and its messages."""
        session = get_object_or_404(GuestChatSession, pk=pk)
        session.delete()
        return Response({'deleted': True}, status=status.HTTP_200_OK)