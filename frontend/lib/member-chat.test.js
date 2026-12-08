import { describe, expect, it } from 'vitest';
import { isMine, lastMessagePreview, markThreadRead, peopleLabel, totalUnread, unreadIncoming } from './member-chat';

const msg = (id, senderId, isRead = false) => ({ id, sender: { id: senderId }, is_read: isRead });

describe('member chat helpers', () => {
    it('decides "mine" by sender id, never for system notices', () => {
        expect(isMine(msg(1, 7), 7)).toBe(true);
        expect(isMine(msg(1, 8), 7)).toBe(false);
        expect(isMine({ id: 2, sender: { id: null } }, 7)).toBe(false);
        expect(isMine(msg(1, 7), null)).toBe(false);
    });

    it('applies a read receipt to the right side', () => {
        const rows = [msg(1, 7), msg(2, 8)];
        // I read: the other side's messages become read.
        expect(markThreadRead(rows, true, 7).map((m) => m.is_read)).toEqual([false, true]);
        // They read: mine become read.
        expect(markThreadRead(rows, false, 7).map((m) => m.is_read)).toEqual([true, false]);
    });

    it('counts unread', () => {
        expect(unreadIncoming([msg(1, 7), msg(2, 8), msg(3, 8, true)], 7)).toBe(1);
        expect(totalUnread({ unread_count: 2 }, [{ unread_count: 1 }, { unread_count: 0 }, {}])).toBe(3);
        expect(totalUnread(undefined, undefined)).toBe(0);
    });

    it('labels and previews', () => {
        expect(peopleLabel('client')).toBe('Sellers');
        expect(peopleLabel('seller')).toBe('Clients');
        expect(lastMessagePreview({ text: 'Hi', from_me: true })).toBe('You: Hi');
        expect(lastMessagePreview({ text: '', from_me: false })).toBe('📎 Attachment');
        expect(lastMessagePreview(null)).toBe('');
    });
});
