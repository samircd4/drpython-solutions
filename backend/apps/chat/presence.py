"""
Who is online, counted per socket.

Every authenticated chat socket (the per-user `ws/me/`, the older per-thread
`ws/chat/<id>/`, the staff `ws/guest-watch/`) counts one connection for its user
while it is open. A user is online while their count is above zero, so closing one
of several tabs (or switching threads in the admin inbox) no longer marks them
offline. Staff connections are also counted together: the team is online while any
staff member has a socket open.

Counters live in the Django cache (Redis outside development) and change with
atomic incr/decr, so workers share them. A counter is never deleted at zero, only
left to expire: deleting could drop a connect that landed between the decrement
and the delete. If a worker dies without running its disconnects, the counter it
inflated expires after COUNT_TTL (refreshed while any socket of the user is open).
"""
from django.core.cache import cache

COUNT_TTL = 24 * 60 * 60
STAFF_KEY = "presence:staff"


def _user_key(user_id):
    return f"presence:user:{user_id}"


def _incr(key):
    cache.add(key, 0, timeout=COUNT_TTL)
    try:
        count = cache.incr(key)
    except ValueError:  # expired between add() and incr()
        cache.set(key, 1, timeout=COUNT_TTL)
        count = 1
    cache.touch(key, COUNT_TTL)
    return count


def _decr(key):
    try:
        count = cache.decr(key)
    except ValueError:  # already expired: nothing to take away
        return 0
    if count < 0:  # more disconnects than connects (an expired counter came back)
        cache.set(key, 0, timeout=COUNT_TTL)
        return 0
    return count


def connect(user):
    """
    Count a socket of `user` that just opened. Returns (user_came_online,
    team_came_online): whether this is the user's first socket, and for staff
    whether it is the team's first.
    """
    came_online = _incr(_user_key(user.pk)) == 1
    team_came_online = user.is_staff and _incr(STAFF_KEY) == 1
    return came_online, team_came_online


def disconnect(user):
    """The mirror of connect(): (user_went_offline, team_went_offline)."""
    went_offline = _decr(_user_key(user.pk)) == 0
    team_went_offline = user.is_staff and _decr(STAFF_KEY) == 0
    return went_offline, team_went_offline


def refresh(user):
    """Keep the counters of a long-lived socket from expiring (called on ping)."""
    cache.touch(_user_key(user.pk), COUNT_TTL)
    if user.is_staff:
        cache.touch(STAFF_KEY, COUNT_TTL)


def is_online(user_id):
    return bool(user_id) and (cache.get(_user_key(user_id)) or 0) > 0


def online_ids(user_ids):
    """The subset of `user_ids` that is online, in one cache round trip."""
    ids = [uid for uid in set(user_ids) if uid]
    if not ids:
        return set()
    counts = cache.get_many([_user_key(uid) for uid in ids])
    return {uid for uid in ids if (counts.get(_user_key(uid)) or 0) > 0}


def staff_online():
    """Whether any staff member has a chat socket open."""
    return (cache.get(STAFF_KEY) or 0) > 0
