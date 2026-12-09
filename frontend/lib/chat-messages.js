/**
 * Helpers shared by every chat UI (public widget, admin inbox, dashboard comms).
 */

/**
 * Normalise an API / WebSocket message into the `ChatMessageList` shape.
 * `fromMe` decides the side of the bubble: the caller knows who "me" is
 * (`!from_client` for staff in a thread, `!from_guest` for staff with a visitor…).
 */
export function toChatMessage(m, fromMe) {
    return {
        id: m.id,
        text: m.text,
        fromMe,
        timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
        is_read: m.is_read,
        attachment: m.attachment || null,
        attachment_name: m.attachment_name || null,
        attachment_size: m.attachment_size ?? null,
        // Thread messages only: who sent it ({ name, avatar }) and the quoted message, if any.
        sender: m.sender ?? null,
        // A notice from Dr Python rather than a person (e.g. "Support joined the conversation").
        system: m.sender_role === 'system',
        replyTo: m.reply_to
            ? {
                  id: m.reply_to.id,
                  text: m.reply_to.text || '',
                  attachmentName: m.reply_to.attachment_name || null,
                  senderName: m.reply_to.sender_name || '',
              }
            : null,
    };
}

/** One line describing a message for a reply quote: its text, else its file name. */
export function replySnippet(msg) {
    if (!msg) return '';
    const text = (msg.text || '').trim();
    if (text) return text;
    const file = msg.attachmentName ?? msg.attachment_name;
    return file ? `📎 ${file}` : 'Attachment';
}

/** The reply target the composer shows: `{ id, name, text }` from a list message. */
export function toReplyTarget(msg, fallbackName) {
    return { id: msg.id, name: msg.sender?.name || fallbackName || '', text: replySnippet(msg) };
}

/** Pull a readable message out of an API error from a chat send. */
export function sendErrorMessage(err) {
    const data = err?.data;
    const first = (v) => (Array.isArray(v) ? v[0] : v);
    return (
        first(data?.attachment) ||
        first(data?.text) ||
        first(data?.detail) ||
        first(data?.error) ||
        "Couldn't send. Check your connection and try again."
    );
}

/** Append a message unless one with the same id is already there (REST reply + WS echo). */
export function appendUnique(list, msg) {
    const rows = list ?? [];
    return rows.some((m) => m.id === msg.id) ? rows : [...rows, msg];
}

/** Two short sine notes (G5 → C6) for a new incoming message. */
export function playNotificationSound() {
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;
        const note = (freq, start, end) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + start);
            gain.gain.setValueAtTime(0.08, now + start);
            gain.gain.exponentialRampToValueAtTime(0.001, now + end);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + start);
            osc.stop(now + end);
        };
        note(783.99, 0, 0.3); // G5
        note(1046.5, 0.08, 0.38); // C6
    } catch {
        // Autoplay policy or no audio device: stay silent.
    }
}
