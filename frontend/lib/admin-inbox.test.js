import { describe, expect, it } from 'vitest';
import {
    appendToPages,
    flattenPages,
    mapPages,
    olderPageParam,
    roleTag,
    countSupportPending,
    applyClientEvent,
    applyGuestEvent,
    directName,
    displayName,
    formatRowTime,
    guestName,
    initials,
    markRead,
    matchesSearch,
    sortByRecent,
    sumUnread,
} from './admin-inbox';

const now = new Date(2026, 11, 3, 15, 0); // Thu 3 Dec 2026, 15:00 local

const client = (over) => ({
    id: 'CLT-001',
    user_id: 7,
    chat_thread_id: 11,
    full_name: 'Ada Lovelace',
    unread_count: 0,
    is_online: false,
    last_message: null,
    ...over,
});

describe('names', () => {
    it('prefers display name, then full name, then first + last, then username', () => {
        expect(displayName({ display_name: 'Ada Codes', full_name: 'Ada L' })).toBe('Ada Codes');
        expect(displayName({ full_name: 'Ada Lovelace' })).toBe('Ada Lovelace');
        expect(displayName({ first_name: 'Ada', last_name: 'L' })).toBe('Ada L');
        expect(displayName({ username: 'ada' })).toBe('ada');
    });

    it('names a visitor by name, email, then a short id', () => {
        expect(guestName({ id: 'x', name: 'Grace' })).toBe('Grace');
        expect(guestName({ id: 'x', name: 'Guest', email: 'g@example.test' })).toBe('g@example.test');
        expect(guestName({ id: '1a2b3c4d-5e6f', name: 'Guest' })).toBe('Visitor 1a2b3c4d');
    });

    it('makes initials', () => {
        expect(initials('Ada Lovelace')).toBe('AL');
        expect(initials('ada')).toBe('AD');
        expect(initials('')).toBe('?');
    });
});

describe('formatRowTime', () => {
    it('shows the time today, then Yesterday, weekday, day + month, full date', () => {
        expect(formatRowTime(new Date(2026, 11, 3, 9, 5), now)).toBe('09:05');
        expect(formatRowTime(new Date(2026, 11, 2, 23, 0), now)).toBe('Yesterday');
        expect(formatRowTime(new Date(2026, 10, 30, 12, 0), now)).toBe('Mon');
        expect(formatRowTime(new Date(2026, 8, 1, 12, 0), now)).toBe('1 Sep');
        expect(formatRowTime(new Date(2025, 11, 1, 12, 0), now)).toBe('1 Dec 2025');
        expect(formatRowTime(null, now)).toBe('');
    });
});

describe('applyClientEvent', () => {
    const rows = [client({ id: 'CLT-002', user_id: 8 }), client()];

    it('counts a client message as unread and moves the row to the top', () => {
        const next = applyClientEvent(rows, {
            type: 'client_message',
            client_id: 7,
            message: { id: 1, text: 'Hi', from_client: true, is_read: false, timestamp: now.toISOString() },
        });
        expect(next[0].id).toBe('CLT-001');
        expect(next[0].unread_count).toBe(1);
        expect(next[0].last_message.text).toBe('Hi');
    });

    it('keeps the open conversation at zero unread', () => {
        const next = applyClientEvent(
            rows,
            { type: 'client_message', client_id: 7, message: { id: 1, text: 'Hi', from_client: true } },
            7,
        );
        expect(next[0].unread_count).toBe(0);
    });

    it("does not count staff replies, and labels a file-only message", () => {
        const next = applyClientEvent(rows, {
            type: 'client_message',
            client_id: 7,
            message: { id: 2, text: '', from_client: false },
        });
        expect(next[0].unread_count).toBe(0);
        expect(next[0].last_message.text).toBe('Sent an attachment');
    });

    it('clears typing when the person goes offline', () => {
        const typing = applyClientEvent(rows, { type: 'client_typing', client_id: 7, is_typing: true });
        expect(typing[1].is_typing).toBe(true);
        const offline = applyClientEvent(typing, { type: 'client_presence', client_id: 7, status: 'offline' });
        expect(offline[1]).toMatchObject({ is_online: false, is_typing: false });
    });

    it('zeroes unread when staff read the thread', () => {
        const unread = [client({ unread_count: 3, last_message: { text: 'x', is_read: false } })];
        const next = applyClientEvent(unread, { type: 'client_read_receipt', client_id: 7, is_staff: true });
        expect(next[0].unread_count).toBe(0);
        expect(next[0].last_message.is_read).toBe(true);
    });

    it('returns the same list for someone not in it (e.g. a seller event on the client list)', () => {
        expect(applyClientEvent(rows, { type: 'client_typing', client_id: 99, is_typing: true })).toBe(rows);
    });
});

describe('applyGuestEvent', () => {
    const rows = [{ id: 'aaa', name: 'Guest', unread_count: 0 }, { id: 'bbb', name: 'Grace', unread_count: 1 }];

    it('applies only the visitor details that changed', () => {
        const next = applyGuestEvent(rows, {
            type: 'identify',
            session_id: 'aaa',
            page_url: 'https://example.com/pricing',
            country: 'Bangladesh',
        });
        expect(next[0]).toEqual({
            id: 'aaa',
            name: 'Guest',
            unread_count: 0,
            page_url: 'https://example.com/pricing',
            country: 'Bangladesh',
        });
        expect(next[1]).toBe(rows[1]);
    });

    it('adds a session it has not seen, at the top', () => {
        const next = applyGuestEvent(rows, {
            type: 'new_message',
            session_id: 'ccc',
            session_name: 'New',
            message: { id: 5, text: 'Hello', from_guest: true },
        });
        expect(next[0]).toMatchObject({ id: 'ccc', unread_count: 1, is_online: true });
        expect(next).toHaveLength(3);
    });

    it('counts a visitor message and moves the session up', () => {
        const next = applyGuestEvent(rows, {
            type: 'new_message',
            session_id: 'bbb',
            message: { id: 6, text: 'Again', from_guest: true },
        });
        expect(next[0]).toMatchObject({ id: 'bbb', unread_count: 2 });
    });

    it('zeroes unread when staff read it, not when the visitor reads ours', () => {
        const staffRead = applyGuestEvent(rows, { type: 'read_receipt', session_id: 'bbb', from_guest: false });
        expect(staffRead[1].unread_count).toBe(0);
        const guestRead = applyGuestEvent(rows, { type: 'read_receipt', session_id: 'bbb', from_guest: true });
        expect(guestRead[1].unread_count).toBe(1);
    });
});

describe('helpers', () => {
    it('marks only the side that was read', () => {
        const msgs = [
            { id: 1, from_client: true, is_read: false },
            { id: 2, from_client: false, is_read: false },
        ];
        const staffRead = markRead(msgs, true, (m) => m.from_client);
        expect(staffRead.map((m) => m.is_read)).toEqual([true, false]);
        const clientRead = markRead(msgs, false, (m) => m.from_client);
        expect(clientRead.map((m) => m.is_read)).toEqual([false, true]);
    });

    it('sums unread and searches the shown fields', () => {
        expect(sumUnread([{ unread_count: 2 }, {}, { unread_count: 1 }])).toBe(3);
        expect(matchesSearch(client(), 'love', 'clients')).toBe(true);
        expect(matchesSearch(client(), 'clt-001', 'clients')).toBe(true);
        expect(matchesSearch({ id: 'a', name: 'Guest', page_url: '/pricing' }, 'pricing', 'visitors')).toBe(true);
        expect(matchesSearch(client(), 'zzz', 'clients')).toBe(false);
    });

    it('names a client and seller conversation and searches both sides', () => {
        const row = {
            client: { name: 'Ada Lovelace', username: 'ada', email: 'ada@x.test', profile_id: 'CLT-001' },
            seller: { name: 'Linus Studio', username: 'linus', email: 'linus@x.test', profile_id: 'SLR-001' },
        };
        expect(directName(row)).toBe('Ada Lovelace ↔ Linus Studio');
        expect(matchesSearch(row, 'linus@', 'direct')).toBe(true);
        expect(matchesSearch(row, 'clt-001', 'direct')).toBe(true);
        expect(matchesSearch(row, 'grace', 'direct')).toBe(false);
    });

    it('labels member roles and Dr Python Support, never system notices', () => {
        expect(roleTag('client')).toBe('Client');
        expect(roleTag('seller')).toBe('Seller');
        expect(roleTag('staff')).toBe('Dr Python Support');
        expect(roleTag('system')).toBe('');
        expect(roleTag(undefined)).toBe('');
    });

    it('counts conversations waiting for support to join', () => {
        expect(
            countSupportPending([
                { support: { status: 'pending' } },
                { support: { status: 'joined' } },
                { support: null },
                {},
            ]),
        ).toBe(1);
        expect(countSupportPending(undefined)).toBe(0);
    });

    it('sorts by the latest message, with silent conversations last in server order', () => {
        const rows = [
            { id: 'a', last_message: null },
            { id: 'b', last_message: { timestamp: '2026-12-01T10:00:00Z' } },
            { id: 'c', last_message: null },
            { id: 'd', last_message: { timestamp: '2026-12-03T10:00:00Z' } },
        ];
        expect(sortByRecent(rows).map((r) => r.id)).toEqual(['d', 'b', 'a', 'c']);
    });
});

describe('paged history', () => {
    const page = (ids, has_more = false) => ({ results: ids.map((id) => ({ id, is_read: false })), has_more });
    const data = { pages: [page([3, 4], true), page([1, 2])], pageParams: [null, 3] };

    it('flattens pages oldest first', () => {
        expect(flattenPages(data).map((m) => m.id)).toEqual([1, 2, 3, 4]);
        expect(flattenPages(undefined)).toEqual([]);
    });

    it('appends to the newest page once', () => {
        const next = appendToPages(data, { id: 5 });
        expect(flattenPages(next).map((m) => m.id)).toEqual([1, 2, 3, 4, 5]);
        expect(next.pages[0].results.at(-1).id).toBe(5);
        expect(appendToPages(next, { id: 5 })).toBe(next);
        expect(appendToPages(data, { id: 1 })).toBe(data); // already on an older page
        expect(appendToPages(undefined, { id: 5 })).toBeUndefined(); // nothing cached yet
    });

    it('maps every page', () => {
        const read = mapPages(data, (rows) => rows.map((m) => ({ ...m, is_read: true })));
        expect(flattenPages(read).every((m) => m.is_read)).toBe(true);
        expect(read.pageParams).toBe(data.pageParams);
    });

    it('uses the oldest id of a page as the cursor for the page before it', () => {
        expect(olderPageParam(page([3, 4], true))).toBe(3);
        expect(olderPageParam(page([1, 2], false))).toBeUndefined();
        expect(olderPageParam(page([], true))).toBeUndefined();
    });
});
