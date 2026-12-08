"""
REST send limits for chat. Text messages and file uploads are counted separately:
a conversation needs many short messages, while uploads are the expensive part.
Rates live in REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"].
"""
from rest_framework.throttling import UserRateThrottle


class ChatMessageThrottle(UserRateThrottle):
    """Every message sent over REST, per user."""
    scope = "chat_message"


class ChatUploadThrottle(UserRateThrottle):
    """Messages that carry a file, per user."""
    scope = "chat_upload"


def send_throttles(request):
    """The throttles for a send: always the message limit, plus the upload limit with a file."""
    throttles = [ChatMessageThrottle()]
    if request.FILES:
        throttles.append(ChatUploadThrottle())
    return throttles
