import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from asgiref.sync import sync_to_async

from .models import ChatMessage, ChatThread, GuestChatSession, GuestChatMessage
from .serializers import ChatMessageSerializer, GuestChatMessageSerializer


@sync_to_async
def track_staff_connect(user_id):
    """Increment staff connection count and update global online status."""
    key = f"staff_conn_count_{user_id}"
    count = cache.get(key, 0) + 1
    cache.set(key, count, timeout=86400)
    
    staff_list = cache.get("active_staff_users", [])
    if not isinstance(staff_list, list):
        staff_list = []
    if user_id not in staff_list:
        staff_list.append(user_id)
    cache.set("active_staff_users", staff_list, timeout=86400)


@sync_to_async
def track_staff_disconnect(user_id):
    """Decrement staff connection count and update global online status."""
    key = f"staff_conn_count_{user_id}"
    count = max(0, cache.get(key, 1) - 1)
    if count == 0:
        cache.delete(key)
        staff_list = cache.get("active_staff_users", [])
        if isinstance(staff_list, list) and user_id in staff_list:
            staff_list.remove(user_id)
            cache.set("active_staff_users", staff_list, timeout=86400)
    else:
        cache.set(key, count, timeout=86400)


@sync_to_async
def is_any_staff_online():
    """Return True if at least one staff user is connected."""
    staff_list = cache.get("active_staff_users", [])
    return isinstance(staff_list, list) and len(staff_list) > 0


class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.user = self.scope.get('user')
        self.thread_id = self.scope['url_route']['kwargs']['thread_id']
        self.thread_group_name = f"chat_{self.thread_id}"

        print(f"[WebSocket] Connection attempt from user: {self.user} for thread: {self.thread_id}")

        # ── Security Gate ────────────────────────────────────────────────────
        # Reject unauthenticated connections immediately.
        if not self.user or isinstance(self.user, AnonymousUser):
            print(f"[WebSocket] Connection rejected: Unauthenticated user (code 4001)")
            await self.close(code=4001)
            return

        # Validate tenant access:
        #   - Staff users may connect to any thread.
        #   - Clients may only connect to their own thread.
        is_authorised = await self.check_thread_access(self.user, int(self.thread_id))
        if not is_authorised:
            print(f"[WebSocket] Connection rejected: User {self.user.username} not authorized for thread {self.thread_id} (code 4003)")
            await self.close(code=4003)
            return

        self.thread_client_id = await self.get_thread_client_id(int(self.thread_id))

        # Join thread group and accept the connection
        await self.channel_layer.group_add(
            self.thread_group_name,
            self.channel_name
        )
        await self.accept()
        print(f"[WebSocket] Connection accepted for user: {self.user.username}, thread: {self.thread_id}")

        if self.user.is_staff:
            await track_staff_connect(self.user.id)
            # Broadcast "online" presence to the group
            await self.channel_layer.group_send(
                self.thread_group_name,
                {
                    "type": "chat_event",
                    "event": {
                        "type": "presence",
                        "status": "online",
                        "is_staff": True,
                        "sender_id": self.user.id
                    }
                }
            )
        else:
            # Cache online status and notify watch group if user is client
            cache.set(f"user_online_{self.user.id}", True, timeout=86400)
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "client_presence",
                        "client_id": self.user.id,
                        "status": "online"
                    }
                }
            )
            # Immediately notify connecting client of current staff online status
            staff_online = await is_any_staff_online()
            await self.send(text_data=json.dumps({
                "type": "presence",
                "status": "online" if staff_online else "offline",
                "is_staff": True
            }))

    async def disconnect(self, close_code):
        if hasattr(self, 'user') and self.user and self.user.is_staff:
            await track_staff_disconnect(self.user.id)
        elif hasattr(self, 'user') and not self.user.is_staff:
            from django.core.cache import cache
            cache.delete(f"user_online_{self.user.id}")
            # Clear typing indicator for this client
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "client_typing",
                        "client_id": self.user.id,
                        "is_typing": False
                    }
                }
            )
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "client_presence",
                        "client_id": self.user.id,
                        "status": "offline"
                    }
                }
            )

        if hasattr(self, 'thread_group_name'):
            # Broadcast typing:false then "offline" presence to the group
            await self.channel_layer.group_send(
                self.thread_group_name,
                {
                    "type": "chat_event",
                    "event": {
                        "type": "typing",
                        "is_typing": False,
                        "is_staff": self.user.is_staff,
                        "sender_id": self.user.id
                    }
                }
            )
            await self.channel_layer.group_send(
                self.thread_group_name,
                {
                    "type": "chat_event",
                    "event": {
                        "type": "presence",
                        "status": "offline",
                        "is_staff": self.user.is_staff,
                        "sender_id": self.user.id
                    }
                }
            )
            await self.channel_layer.group_discard(
                self.thread_group_name,
                self.channel_name
            )

    async def receive(self, text_data):
        text_data_json = json.loads(text_data)
        
        # 1. Check if this is a structured non-message event (e.g. typing or presence)
        event_type = text_data_json.get('type')
        if event_type in ('typing', 'presence', 'read_receipt'):
            if event_type == 'read_receipt':
                await self.mark_messages_as_read(self.user)
                await self.channel_layer.group_send(
                    self.thread_group_name,
                    {
                        "type": "chat_event",
                        "event": {
                            "type": "read_receipt",
                            "reader_id": self.user.id,
                            "is_staff": self.user.is_staff
                        }
                    }
                )
                # Also notify guest_admin_watch about read status change for list updates
                await self.channel_layer.group_send(
                    "guest_admin_watch",
                    {
                        "type": "guest_event",
                        "event": {
                            "type": "client_read_receipt",
                            "client_id": self.thread_client_id if self.user.is_staff else self.user.id,
                            "is_staff": self.user.is_staff
                        }
                    }
                )
            else:
                await self.channel_layer.group_send(
                    self.thread_group_name,
                    {
                        "type": "chat_event",
                        "event": {
                            "type": event_type,
                            "is_staff": self.user.is_staff,
                            "sender_id": self.user.id,
                            **{k: v for k, v in text_data_json.items() if k != 'type'}
                        }
                    }
                )
                if event_type == 'typing' and not self.user.is_staff:
                    await self.channel_layer.group_send(
                        "guest_admin_watch",
                        {
                            "type": "guest_event",
                            "event": {
                                "type": "client_typing",
                                "client_id": self.user.id,
                                "is_typing": text_data_json.get('is_typing', False)
                            }
                        }
                    )
            return

        # 2. Fallback to standard chat message handling
        message_text = text_data_json.get('message', '').strip()
        if not message_text:
            return

        # Use scope user as the sender — never trust a client-supplied sender_id.
        message_obj = await self.save_chat_message(self.user, message_text)
        serialized_message = await self.serialize_chat_message(message_obj)

        # Broadcast to the thread group so all connected parties receive it.
        await self.channel_layer.group_send(
            self.thread_group_name,
            {
                "type": "chat_message",
                "message": serialized_message
            }
        )

        # Also broadcast message to admin watch group
        if hasattr(self, 'thread_client_id') and self.thread_client_id:
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "client_message",
                        "client_id": self.thread_client_id,
                        "message": serialized_message
                    }
                }
            )

    async def chat_message(self, event):
        """Handler invoked by the channel layer for every group_send."""
        await self.send(text_data=json.dumps({
            "message": event['message']
        }))

    async def chat_event(self, event):
        """Handler for forwarding typed events like presence or typing status."""
        await self.send(text_data=json.dumps(event['event']))

    # ── Database helpers (run in a thread pool) ──────────────────────────────

    @database_sync_to_async
    def get_thread_client_id(self, thread_id):
        thread = ChatThread.objects.filter(pk=thread_id).first()
        return thread.client_id if thread else None

    @database_sync_to_async
    def check_thread_access(self, user, thread_id):
        """
        Returns True if the user is authorised to connect to this thread:
          - Staff can access any thread.
          - A client can only access their own thread.
        """
        if user.is_staff:
            return ChatThread.objects.filter(pk=thread_id).exists()
        return ChatThread.objects.filter(pk=thread_id, client=user).exists()

    @database_sync_to_async
    def save_chat_message(self, sender, message_text):
        thread = ChatThread.objects.get(id=self.thread_id)
        message = ChatMessage.objects.create(
            thread=thread,
            sender=sender,
            text=message_text
        )
        # Touch thread timestamp so it floats to the top of the sidebar list.
        thread.save()
        return message

    @database_sync_to_async
    def serialize_chat_message(self, message_obj):
        return ChatMessageSerializer(message_obj).data

    @database_sync_to_async
    def mark_messages_as_read(self, user):
        try:
            thread = ChatThread.objects.get(id=self.thread_id)
            if user.is_staff:
                # Staff read client's messages
                thread.messages.filter(sender__is_staff=False, is_read=False).update(is_read=True)
            else:
                # Client read staff's messages
                thread.messages.filter(sender__is_staff=True, is_read=False).update(is_read=True)
        except Exception as e:
            print(f"[WebSocket] Error marking messages read: {e}")


class GuestChatConsumer(AsyncWebsocketConsumer):
    """
    WebSocket consumer for unauthenticated visitors on the public landing page.
    Auth is done via a UUID session ID passed as ?session_id=<uuid> in the URL.
    """

    async def connect(self):
        from urllib.parse import parse_qs
        query_string = self.scope.get("query_string", b"").decode()
        params = parse_qs(query_string)
        session_ids = params.get("session_id", [])

        if not session_ids:
            print("[GuestWS] Rejected: no session_id in query string")
            await self.close(code=4001)
            return

        self.session_uuid = session_ids[0]
        self.group_name = f"guest_{self.session_uuid}"

        # Get or create the guest session
        self.session = await self.get_or_create_session(self.session_uuid)
        if not self.session:
            await self.close(code=4002)
            return

        await self.mark_online(self.session, True)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        print(f"[GuestWS] Connected: session {self.session_uuid}")

        # Send any pending admin messages that arrived while offline
        history = await self.get_message_history(self.session)
        await self.send(text_data=json.dumps({"type": "history", "messages": history}))

        # Send current staff online status to the connecting guest
        staff_online = await is_any_staff_online()
        await self.send(text_data=json.dumps({
            "type": "presence",
            "status": "online" if staff_online else "offline",
            "is_staff": True
        }))

        # Broadcast presence to any admin watching this guest session
        await self.channel_layer.group_send(
            "guest_admin_watch",
            {"type": "guest_event", "event": {"type": "presence", "status": "online", "session_id": self.session_uuid}}
        )

    async def disconnect(self, close_code):
        if hasattr(self, 'session'):
            await self.mark_online(self.session, False)
            await self.channel_layer.group_discard(self.group_name, self.channel_name)
            # Clear typing indicator for this guest before broadcasting offline
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {"type": "guest_event", "event": {"type": "typing", "session_id": self.session_uuid, "is_typing": False}}
            )
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {"type": "guest_event", "event": {"type": "presence", "status": "offline", "session_id": self.session_uuid}}
            )

    async def receive(self, text_data):
        data = json.loads(text_data)
        event_type = data.get("type")

        if event_type == "typing":
            # Forward typing indicator to admin watchers
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {"type": "guest_event", "event": {"type": "typing", "session_id": self.session_uuid, **data}}
            )
            return

        if event_type == "read_receipt":
            await self.mark_admin_messages_read(self.session)
            # Broadcast read receipt to admin watch group so admin knows
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "read_receipt",
                        "session_id": self.session_uuid,
                        "from_guest": True
                    }
                }
            )
            return

        if event_type == "identify":
            # Guest sends their name/email/page so admin sees context
            name = data.get("name", "")
            email = data.get("email", "")
            page = data.get("page", "")
            await self.update_session_info(self.session, name, email, page)
            return

        # Default: treat as a chat message
        text = data.get("message", "").strip()
        if not text:
            return

        msg = await self.save_message(self.session, text, from_guest=True)
        msg_data = {"id": msg.id, "text": msg.text, "from_guest": True, "timestamp": msg.created_at.isoformat(), "is_read": msg.is_read}

        # Echo back to the guest's own connection
        await self.send(text_data=json.dumps({"type": "message", "message": msg_data}))

        # Notify admin panel
        await self.channel_layer.group_send(
            "guest_admin_watch",
            {
                "type": "guest_event",
                "event": {
                    "type": "new_message",
                    "session_id": self.session_uuid,
                    "session_name": self.session.name or "Guest",
                    "message": msg_data
                }
            }
        )

    async def chat_message(self, event):
        """Admin reply forwarded from group_send into this guest's WebSocket."""
        await self.send(text_data=json.dumps({"type": "message", "message": event["message"]}))

    async def guest_event(self, event):
        """Forward generic guest events (used for admin watch group)."""
        await self.send(text_data=json.dumps(event["event"]))

    # ── DB helpers ────────────────────────────────────────────────────────────────

    @database_sync_to_async
    def get_or_create_session(self, uuid_str):
        try:
            session, _ = GuestChatSession.objects.get_or_create(id=uuid_str)
            return session
        except Exception as e:
            print(f"[GuestWS] Session error: {e}")
            return None

    @database_sync_to_async
    def mark_online(self, session, status):
        GuestChatSession.objects.filter(pk=session.pk).update(is_online=status)

    @database_sync_to_async
    def update_session_info(self, session, name, email, page):
        update_kwargs = {}
        if name:
            update_kwargs["name"] = name
        if email:
            update_kwargs["email"] = email
        if page:
            update_kwargs["page_url"] = page
        if update_kwargs:
            GuestChatSession.objects.filter(pk=session.pk).update(**update_kwargs)
            # Update local reference too
            for k, v in update_kwargs.items():
                setattr(session, k, v)

    @database_sync_to_async
    def save_message(self, session, text, from_guest=True):
        return GuestChatMessage.objects.create(session=session, text=text, from_guest=from_guest)

    @database_sync_to_async
    def get_message_history(self, session):
        msgs = GuestChatMessage.objects.filter(session=session).order_by("created_at")
        return [
            {"id": m.id, "text": m.text, "from_guest": m.from_guest, "timestamp": m.created_at.isoformat(), "is_read": m.is_read}
            for m in msgs
        ]

    @database_sync_to_async
    def mark_admin_messages_read(self, session):
        try:
            GuestChatMessage.objects.filter(session=session, from_guest=False, is_read=False).update(is_read=True)
        except Exception as e:
            print(f"[GuestWS] Error marking admin messages read: {e}")


class GuestWatchConsumer(AsyncWebsocketConsumer):
    """
    WebSocket consumer for staff/admins to monitor guest/visitor chat activity.
    Requires authentication and staff privileges.
    """
    async def connect(self):
        self.user = self.scope.get('user')

        print(f"[GuestWatchWS] Connection attempt from user: {self.user}")

        # Reject unauthenticated or non-staff connections immediately
        if not self.user or isinstance(self.user, AnonymousUser) or not self.user.is_staff:
            print(f"[GuestWatchWS] Connection rejected: Unauthorized user (code 4003)")
            await self.close(code=4003)
            return

        self.group_name = "guest_admin_watch"

        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name
        )
        await self.accept()
        print(f"[GuestWatchWS] Connected: admin {self.user.username}")

        if hasattr(self, 'user') and self.user and self.user.is_staff:
            await track_staff_connect(self.user.id)

    async def disconnect(self, close_code):
        if hasattr(self, 'user') and self.user and self.user.is_staff:
            await track_staff_disconnect(self.user.id)

        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name
            )
            username = getattr(self.user, 'username', '') if hasattr(self, 'user') and self.user else ''
            print(f"[GuestWatchWS] Disconnected: admin {username}")

    async def receive(self, text_data):
        data = json.loads(text_data)
        event_type = data.get("type")

        if event_type == "typing":
            session_id = data.get("session_id")
            is_typing = data.get("is_typing", False)
            if session_id:
                # Forward admin typing status to the specific guest group: guest_{session_id}
                await self.channel_layer.group_send(
                    f"guest_{session_id}",
                    {
                        "type": "guest_event",
                        "event": {
                            "type": "typing",
                            "is_typing": is_typing,
                            "from_guest": False,
                            "is_staff": True
                        }
                    }
                )
        elif event_type == "read_receipt":
            session_id = data.get("session_id")
            if session_id:
                await self.mark_guest_messages_read(session_id)
                # Broadcast read receipt to guest WebSocket group
                await self.channel_layer.group_send(
                    f"guest_{session_id}",
                    {
                        "type": "guest_event",
                        "event": {
                            "type": "read_receipt"
                        }
                    }
                )
                # Broadcast read receipt back to all admins watching
                await self.channel_layer.group_send(
                    "guest_admin_watch",
                    {
                        "type": "guest_event",
                        "event": {
                            "type": "read_receipt",
                            "session_id": session_id,
                            "from_guest": False
                        }
                    }
                )

    @database_sync_to_async
    def mark_guest_messages_read(self, session_id):
        try:
            GuestChatMessage.objects.filter(session_id=session_id, from_guest=True, is_read=False).update(is_read=True)
        except Exception as e:
            print(f"[GuestWatchWS] Error marking guest messages read: {e}")

    async def guest_event(self, event):
        """Forward guest events (presence, typing, new message) to the connected admin."""
        await self.send(text_data=json.dumps(event["event"]))