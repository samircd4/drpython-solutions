import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, getFreshAccessToken } from './api';

const ok = (body) =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));

describe('api: chat replies and info-card stats', () => {
    beforeEach(() => {
        global.fetch = vi.fn(() => ok({}));
        localStorage.clear();
        localStorage.setItem('access_token', 'a.b.c');
    });
    afterEach(() => vi.restoreAllMocks());

    const lastCall = () => {
        const [url, init] = global.fetch.mock.calls.at(-1);
        return { url: String(url), init };
    };

    it('sends reply_to with a text message only when replying', async () => {
        await api.sendChatMessage(11, 'Hi', true, 42);
        expect(lastCall().url).toMatch(/\/admin\/communications\/11\/send_message\/$/);
        expect(JSON.parse(lastCall().init.body)).toEqual({ text: 'Hi', reply_to: 42 });

        await api.sendChatMessage(null, 'Hello', false);
        expect(lastCall().url).toMatch(/\/client\/communications\/send_message\/$/);
        expect(JSON.parse(lastCall().init.body)).toEqual({ text: 'Hello' });
    });

    it('adds reply_to to multipart sends', async () => {
        const file = new File(['x'], 'a.txt', { type: 'text/plain' });
        await api.sendAdminChatMessageWithAttachment(11, 'see file', file, 7);
        expect(lastCall().init.body.get('reply_to')).toBe('7');
        expect(lastCall().init.body.get('attachment')).toBeInstanceOf(File);

        await api.sendAdminChatMessageWithAttachment(11, '', file);
        expect(lastCall().url).toMatch(/\/admin\/communications\/11\/send_message\/$/);
        expect(lastCall().init.body.has('reply_to')).toBe(false);
    });

    it('fetches both stats endpoints', async () => {
        await api.getChatPeerStats('CLT-001');
        expect(lastCall().url).toMatch(/\/admin\/communications\/CLT-001\/peer-stats\/$/);

        await api.getChatTeamStats();
        expect(lastCall().url).toMatch(/\/client\/communications\/team-stats\/$/);
    });
});

describe('getFreshAccessToken (WebSocket URLs)', () => {
    const jwt = (expSeconds) =>
        `h.${btoa(JSON.stringify({ exp: expSeconds })).replace(/=+$/, '')}.s`;
    const inSeconds = (s) => Math.floor(Date.now() / 1000) + s;

    beforeEach(() => {
        localStorage.clear();
        global.fetch = vi.fn();
    });
    afterEach(() => vi.restoreAllMocks());

    it('is null when signed out', async () => {
        expect(await getFreshAccessToken()).toBeNull();
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('keeps a token with time left', async () => {
        const token = jwt(inSeconds(600));
        localStorage.setItem('access_token', token);
        expect(await getFreshAccessToken()).toBe(token);
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('refreshes a token about to expire', async () => {
        localStorage.setItem('access_token', jwt(inSeconds(10)));
        localStorage.setItem('refresh_token', 'r.e.f');
        global.fetch.mockResolvedValue(
            new Response(JSON.stringify({ access: 'new.access.token' }), { status: 200 }),
        );
        expect(await getFreshAccessToken()).toBe('new.access.token');
        expect(String(global.fetch.mock.calls[0][0])).toMatch(/\/auth\/token\/refresh\/$/);
        expect(localStorage.getItem('access_token')).toBe('new.access.token');
    });

    it('keeps the session when the server cannot be reached', async () => {
        const stale = jwt(inSeconds(-60));
        localStorage.setItem('access_token', stale);
        localStorage.setItem('refresh_token', 'r.e.f');
        global.fetch.mockRejectedValue(new TypeError('Failed to fetch'));
        expect(await getFreshAccessToken()).toBeNull();
        expect(localStorage.getItem('access_token')).toBe(stale);
        expect(localStorage.getItem('refresh_token')).toBe('r.e.f');
    });
});

describe('api: client and seller conversations', () => {
    beforeEach(() => {
        global.fetch = vi.fn(() => ok({}));
        localStorage.clear();
        localStorage.setItem('access_token', 'a.b.c');
    });
    afterEach(() => vi.restoreAllMocks());

    const lastCall = () => {
        const [url, init] = global.fetch.mock.calls.at(-1);
        return { url: String(url), init };
    };

    it('picks the member chat prefix from the mode and sends files as multipart', async () => {
        await api.getMemberChatThreads('seller');
        expect(lastCall().url).toMatch(/\/seller\/chat\/threads\/$/);
        await api.getMemberChatSupport('client');
        expect(lastCall().url).toMatch(/\/client\/chat\/support\/$/);
        await api.getMemberChatMessagesPage('client', 5, { limit: 50, before: 9 });
        expect(lastCall().url).toMatch(/\/client\/chat\/threads\/5\/messages\/\?limit=50&before=9$/);

        await api.sendMemberChatMessage('seller', 5, { text: 'Hi', replyTo: 3 });
        expect(lastCall().url).toMatch(/\/seller\/chat\/threads\/5\/messages\/$/);
        expect(JSON.parse(lastCall().init.body)).toEqual({ text: 'Hi', reply_to: 3 });

        const file = new File(['x'], 'a.txt', { type: 'text/plain' });
        await api.sendChatSellerMessage('SLR-001', { text: '', file });
        expect(lastCall().url).toMatch(/\/client\/chat\/sellers\/SLR-001\/messages\/$/);
        expect(lastCall().init.body.get('attachment')).toBeInstanceOf(File);
        expect(lastCall().init.body.has('text')).toBe(false);

        await api.markMemberChatRead('client', 5);
        expect(lastCall().url).toMatch(/\/client\/chat\/threads\/5\/read\/$/);
        expect(lastCall().init.method).toBe('POST');
    });
});
