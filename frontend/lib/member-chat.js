/**
 * Helpers for client and seller conversations (the dashboard's Messages tab and the site's
 * chat widget). "Mine" means sent by the signed-in user: in a direct conversation both sides
 * are members (`from_client` is true for both), so the sender's id decides.
 */

/** Whether a raw API message was sent by user `meId`. System notices (no sender id) never are. */
export function isMine(message, meId) {
    return meId != null && message?.sender?.id === meId;
}

/**
 * Apply a read receipt to raw messages: `iRead` (the receipt is mine) marks the other side's
 * messages read; otherwise the other side read mine.
 */
export function markThreadRead(messages, iRead, meId) {
    if (!Array.isArray(messages)) return messages;
    return messages.map((m) => (isMine(m, meId) !== iRead && !m.is_read ? { ...m, is_read: true } : m));
}

/** How many loaded messages from the other side are still unread. */
export function unreadIncoming(messages, meId) {
    return (messages ?? []).filter((m) => !isMine(m, meId) && !m.is_read).length;
}

/** Total unread for the sidebar dot: the support thread plus every direct conversation. */
export function totalUnread(support, threads) {
    const direct = (threads ?? []).reduce((sum, t) => sum + (t.unread_count || 0), 0);
    return (support?.unread_count || 0) + direct;
}

/** The other side's label in a mode: a client talks to sellers, a seller to clients. */
export function peopleLabel(mode) {
    return mode === 'seller' ? 'Clients' : 'Sellers';
}

/** A short preview of a conversation's last message for the list. */
export function lastMessagePreview(last) {
    if (!last) return '';
    const text = (last.text || '').trim() || '📎 Attachment';
    return last.from_me ? `You: ${text}` : text;
}
