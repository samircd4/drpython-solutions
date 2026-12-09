import { format, isSameDay, isSameYear, subDays } from 'date-fns';
import { formatTime, toDate } from '@/lib/chat-time';

/**
 * Pure helpers for the admin inbox (/admin/communications). Client and seller rows come from
 * GET /admin/clients/ and /admin/sellers/ (each has user_id, chat_thread_id, unread_count,
 * last_message, is_online). Visitor rows come from GET /admin/guest-communications/.
 * Direct rows (client↔seller, read-only for staff) come from GET /admin/direct-conversations/.
 */

export const INBOX_TABS = ['clients', 'sellers', 'direct', 'visitors'];

const ROLE_TAGS = { client: 'Client', seller: 'Seller', staff: 'Dr Python Support' };

/**
 * "Client", "Seller" or "Dr Python Support": the capacity a message was sent in. Empty for
 * system notices.
 */
export function roleTag(role) {
    return ROLE_TAGS[role] ?? '';
}

/** How many client↔seller conversations are waiting for support to join. */
export function countSupportPending(rows) {
    return (rows ?? []).filter((r) => r.support?.status === 'pending').length;
}

/** Title for a client↔seller conversation: "Ada Lovelace ↔ Sid Studio". */
export function directName(row) {
    if (!row) return '';
    return `${row.client?.name || 'Client'} ↔ ${row.seller?.name || 'Seller'}`;
}

/** Name for a client or seller row. */
export function displayName(row) {
    if (!row) return '';
    const full = `${row.first_name || ''} ${row.last_name || ''}`.trim();
    return row.display_name || row.full_name || row.name || full || row.username || row.email || 'User';
}

/** Name for a visitor session: their name, else their email, else "Visitor 1a2b3c4d". */
export function guestName(session) {
    if (!session) return '';
    if (session.name && session.name !== 'Guest') return session.name;
    return session.email || `Visitor ${String(session.id).slice(0, 8)}`;
}

/** Up to two initials for an avatar. */
export function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Time on a conversation row: "14:32" today, "Yesterday", the weekday within a week,
 * "1 Dec" this year, else "1 Dec 2025".
 */
export function formatRowTime(value, now = new Date()) {
    const d = toDate(value);
    if (!d) return '';
    if (isSameDay(d, now)) return formatTime(d);
    if (isSameDay(d, subDays(now, 1))) return 'Yesterday';
    if (d > subDays(now, 6)) return format(d, 'EEE');
    if (isSameYear(d, now)) return format(d, 'd MMM');
    return format(d, 'd MMM yyyy');
}

/** Move the row matching `match` to the top, keeping the others in order. */
function toTop(rows, match) {
    const hit = rows.filter(match);
    return hit.length ? [...hit, ...rows.filter((r) => !match(r))] : rows;
}

/**
 * Apply one `ws/guest-watch/` client event to a client or seller list (seller threads are
 * ChatThreads too, so the same events arrive for them). Rows match on `user_id`.
 * `activeUserId` is the user whose chat is open: their unread count stays 0.
 */
export function applyClientEvent(rows, event, activeUserId = null) {
    if (!Array.isArray(rows)) return rows;
    const { client_id: userId } = event;
    const mine = (r) => r.user_id === userId;
    if (!rows.some(mine)) return rows;
    const patch = (fn) => rows.map((r) => (mine(r) ? { ...r, ...fn(r) } : r));

    switch (event.type) {
        case 'client_presence': {
            const online = event.status === 'online';
            return patch(() => (online ? { is_online: true } : { is_online: false, is_typing: false }));
        }
        case 'client_typing':
            return patch(() => ({ is_typing: Boolean(event.is_typing) }));
        case 'client_message': {
            const m = event.message || {};
            const updated = patch((r) => ({
                is_typing: m.from_client ? false : r.is_typing,
                last_message: {
                    text: m.text || 'Sent an attachment',
                    timestamp: m.timestamp,
                    from_client: m.from_client,
                    is_read: m.is_read,
                },
                unread_count:
                    activeUserId === userId ? 0 : m.from_client ? (r.unread_count || 0) + 1 : r.unread_count,
            }));
            return toTop(updated, mine);
        }
        case 'client_read_receipt':
            return patch((r) => ({
                unread_count: event.is_staff ? 0 : r.unread_count,
                last_message: r.last_message ? { ...r.last_message, is_read: true } : r.last_message,
            }));
        default:
            return rows;
    }
}

/**
 * Apply one `ws/guest-watch/` visitor event to the visitor session list.
 * A message from a session that isn't listed yet adds it at the top.
 */
export function applyGuestEvent(rows, event, activeSessionId = null) {
    if (!Array.isArray(rows)) return rows;
    const id = String(event.session_id);
    const mine = (s) => String(s.id) === id;
    const active = activeSessionId != null && String(activeSessionId) === id;
    const patch = (fn) => rows.map((s) => (mine(s) ? { ...s, ...fn(s) } : s));

    switch (event.type) {
        case 'presence': {
            const online = event.status === 'online';
            return patch(() => (online ? { is_online: true } : { is_online: false, is_typing: false }));
        }
        case 'typing':
            return patch(() => ({ is_typing: Boolean(event.is_typing) }));
        case 'identify': {
            // Only the details that changed arrive (page, time zone, country, name, email).
            const fields = ['name', 'email', 'page_url', 'timezone', 'country'];
            const changed = Object.fromEntries(fields.filter((f) => f in event).map((f) => [f, event[f]]));
            return patch(() => changed);
        }
        case 'new_message': {
            const m = event.message || {};
            if (!rows.some(mine)) {
                const fresh = {
                    id: event.session_id,
                    name: event.session_name,
                    last_message: m,
                    unread_count: active || !m.from_guest ? 0 : 1,
                    is_online: true,
                };
                return [fresh, ...rows];
            }
            const updated = patch((s) => ({
                is_typing: m.from_guest ? false : s.is_typing,
                last_message: m,
                unread_count: active ? 0 : m.from_guest ? (s.unread_count || 0) + 1 : s.unread_count,
            }));
            return toTop(updated, mine);
        }
        case 'read_receipt':
            return patch((s) => ({
                unread_count: event.from_guest ? s.unread_count : 0,
                last_message: s.last_message ? { ...s.last_message, is_read: true } : s.last_message,
            }));
        default:
            return rows;
    }
}

/**
 * Mark messages read after a read receipt. `staffRead` (staff read the other side's messages)
 * marks the incoming ones; otherwise the other side read ours. `isIncoming(m)` tells them apart.
 */
export function markRead(messages, staffRead, isIncoming) {
    if (!Array.isArray(messages)) return messages;
    return messages.map((m) => (isIncoming(m) === staffRead && !m.is_read ? { ...m, is_read: true } : m));
}

/*
 * Paged thread history (useInfiniteQuery). pages[0] is the newest page and each later page
 * is older; within a page, messages run oldest → newest, as the server sends them.
 */

/** All loaded messages, oldest first. */
export function flattenPages(data) {
    if (!data?.pages) return [];
    return [...data.pages].reverse().flatMap((p) => p.results ?? []);
}

/** Add a new message to the newest page, unless any page already has it. */
export function appendToPages(data, msg) {
    if (!data?.pages?.length || !msg) return data;
    if (data.pages.some((p) => (p.results ?? []).some((m) => m.id === msg.id))) return data;
    const [newest, ...older] = data.pages;
    return { ...data, pages: [{ ...newest, results: [...(newest.results ?? []), msg] }, ...older] };
}

/** Apply `fn(messages)` to every loaded page. */
export function mapPages(data, fn) {
    if (!data?.pages) return data;
    return { ...data, pages: data.pages.map((p) => ({ ...p, results: fn(p.results ?? []) })) };
}

/** The cursor for the page before `lastPage`: its oldest message id, if there are more. */
export function olderPageParam(lastPage) {
    const rows = lastPage?.results ?? [];
    return lastPage?.has_more && rows.length ? rows[0].id : undefined;
}

export const sumUnread = (rows) => (rows ?? []).reduce((sum, r) => sum + (r.unread_count || 0), 0);

/**
 * Most recent conversation first; people with no messages go last, keeping the server's order.
 * Live updates already move a row to the top; this sorts the initial load.
 */
export function sortByRecent(rows) {
    const at = (r) => toDate(r.last_message?.timestamp)?.getTime() ?? -Infinity;
    return rows
        .map((r, i) => [r, i])
        .sort(([a, i], [b, j]) => at(b) - at(a) || i - j)
        .map(([r]) => r);
}

/** Case-insensitive search over the fields shown on a row. */
export function matchesSearch(row, query, kind) {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const party = (p) => (p ? `${p.name || ''} ${p.username || ''} ${p.email || ''} ${p.profile_id || ''}` : '');
    const hay =
        kind === 'visitors'
            ? `${guestName(row)} ${row.email || ''} ${row.page_url || ''}`
            : kind === 'direct'
              ? `${party(row.client)} ${party(row.seller)}`
              : `${displayName(row)} ${row.username || ''} ${row.email || ''} ${row.id || ''}`;
    return hay.toLowerCase().includes(q);
}
