import { differenceInMinutes, format, isSameDay, subDays } from 'date-fns';

/** Coerce a Date, ISO string or epoch into a valid Date, or null. */
export function toDate(value) {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

/** "14:32" (24-hour, the visitor's local time zone). */
export function formatTime(value) {
    const d = toDate(value);
    return d ? format(d, 'HH:mm') : '';
}

/** "Wed 2 Dec 2026, 14:32" for tooltips and screen readers. */
export function formatFullDateTime(value) {
    const d = toDate(value);
    return d ? format(d, 'EEE d MMM yyyy, HH:mm') : '';
}

/** "Wed 2 Dec 2026 · 14:32" for the header clock. */
export function formatClock(value) {
    const d = toDate(value);
    return d ? format(d, 'EEE d MMM yyyy · HH:mm') : '';
}

/**
 * Day separator label: "Today", "Yesterday" or "Mon 30 Nov 2026".
 * `now` is injectable for tests.
 */
export function formatDayLabel(value, now = new Date()) {
    const d = toDate(value);
    if (!d) return '';
    if (isSameDay(d, now)) return 'Today';
    if (isSameDay(d, subDays(now, 1))) return 'Yesterday';
    return format(d, 'EEE d MMM yyyy');
}

/**
 * Split messages (each with `timestamp`) into day groups, in order:
 * [{ key: '2026-12-02', date: Date, messages: [...] }, ...]
 * Each message also gets `groupedWithPrev`: same side and sender within 5 minutes,
 * so the UI can tighten the spacing.
 */
export function groupMessagesByDay(messages) {
    const days = [];
    let prev = null;
    for (const msg of messages || []) {
        const d = toDate(msg.timestamp) || new Date();
        const key = format(d, 'yyyy-MM-dd');
        let day = days[days.length - 1];
        if (!day || day.key !== key) {
            day = { key, date: d, messages: [] };
            days.push(day);
            prev = null;
        }
        const groupedWithPrev = Boolean(
            prev &&
            prev.fromMe === msg.fromMe &&
            (prev.sender?.name ?? null) === (msg.sender?.name ?? null) &&
            Math.abs(differenceInMinutes(d, toDate(prev.timestamp) || d)) < 5
        );
        day.messages.push({ ...msg, groupedWithPrev });
        prev = msg;
    }
    return days;
}
