import { describe, expect, it } from 'vitest';
import {
    formatClock,
    formatDayLabel,
    formatFullDateTime,
    formatTime,
    groupMessagesByDay,
    toDate,
} from './chat-time';

const now = new Date(2026, 11, 2, 14, 32); // Wed 2 Dec 2026, 14:32 local

describe('chat-time', () => {
    it('formats time, full date-time and the header clock', () => {
        expect(formatTime(now)).toBe('14:32');
        expect(formatFullDateTime(now)).toBe('Wed 2 Dec 2026, 14:32');
        expect(formatClock(now)).toBe('Wed 2 Dec 2026 · 14:32');
    });

    it('labels today, yesterday and older days', () => {
        expect(formatDayLabel(new Date(2026, 11, 2, 0, 1), now)).toBe('Today');
        expect(formatDayLabel(new Date(2026, 11, 1, 23, 59), now)).toBe('Yesterday');
        expect(formatDayLabel(new Date(2026, 10, 30, 9, 0), now)).toBe('Mon 30 Nov 2026');
    });

    it('handles bad input', () => {
        expect(toDate('nope')).toBeNull();
        expect(formatTime(null)).toBe('');
        expect(formatDayLabel(undefined, now)).toBe('');
    });

    it('groups messages by local day and splits at midnight', () => {
        const days = groupMessagesByDay([
            { id: 1, fromMe: true, timestamp: new Date(2026, 11, 1, 23, 58) },
            { id: 2, fromMe: true, timestamp: new Date(2026, 11, 1, 23, 59) },
            { id: 3, fromMe: true, timestamp: new Date(2026, 11, 2, 0, 0) },
        ]);
        expect(days.map((d) => d.key)).toEqual(['2026-12-01', '2026-12-02']);
        expect(days[0].messages.map((m) => m.id)).toEqual([1, 2]);
        // a new day never groups with the previous message
        expect(days[1].messages[0].groupedWithPrev).toBe(false);
    });

    it('groups same-sender messages within 5 minutes', () => {
        const [day] = groupMessagesByDay([
            { id: 1, fromMe: false, timestamp: new Date(2026, 11, 2, 10, 0) },
            { id: 2, fromMe: false, timestamp: new Date(2026, 11, 2, 10, 3) },
            { id: 3, fromMe: true, timestamp: new Date(2026, 11, 2, 10, 4) },
            { id: 4, fromMe: true, timestamp: new Date(2026, 11, 2, 10, 20) },
        ]);
        expect(day.messages.map((m) => m.groupedWithPrev)).toEqual([false, true, false, false]);
    });
});
