import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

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
        await api.sendChatMessageWithAttachment('see file', file, 7);
        expect(lastCall().init.body.get('reply_to')).toBe('7');
        expect(lastCall().init.body.get('attachment')).toBeInstanceOf(File);

        await api.sendAdminChatMessageWithAttachment(11, '', file);
        expect(lastCall().url).toMatch(/\/admin\/communications\/11\/send_message\/$/);
        expect(lastCall().init.body.has('reply_to')).toBe(false);
    });

    it('pages the client thread and fetches both stats endpoints', async () => {
        await api.getClientChatMessagesPage({ limit: 50, before: 9 });
        expect(lastCall().url).toMatch(/\/client\/communications\/messages\/\?limit=50&before=9$/);

        await api.getChatPeerStats('CLT-001');
        expect(lastCall().url).toMatch(/\/admin\/communications\/CLT-001\/peer-stats\/$/);

        await api.getChatTeamStats();
        expect(lastCall().url).toMatch(/\/client\/communications\/team-stats\/$/);
    });
});
