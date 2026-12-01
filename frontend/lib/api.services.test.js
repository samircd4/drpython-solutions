import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const ok = (body) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));

describe('api: public services', () => {
    beforeEach(() => {
        global.fetch = vi.fn(() => ok([]));
        localStorage.clear();
    });
    afterEach(() => vi.restoreAllMocks());

    const lastCall = () => {
        const [url, init] = global.fetch.mock.calls.at(-1);
        return { url: String(url), init };
    };

    it('lists services with optional filters and no auth header', async () => {
        localStorage.setItem('access_token', 'a.b.c');
        await api.getPublicServices({ category: 'Data', search: 'scrape', featured: true });
        const { url, init } = lastCall();
        expect(url).toMatch(/\/public\/services\/\?category=Data&search=scrape&featured=true$/);
        expect(init.headers.Authorization).toBeUndefined();

        await api.getPublicServices({ category: 'All' });
        expect(lastCall().url).toMatch(/\/public\/services\/$/);
    });

    it('fetches one service by encoded id or slug', async () => {
        await api.getPublicService('price monitor');
        expect(lastCall().url).toMatch(/\/public\/services\/price%20monitor\/$/);
    });

    it('toggles a favorite with auth only when signed in', async () => {
        await api.toggleServiceFavorite('SVC-1');
        expect(lastCall().init.method).toBe('POST');
        expect(lastCall().init.headers.Authorization).toBeUndefined();

        localStorage.setItem('access_token', 'a.b.c');
        await api.toggleServiceFavorite('SVC-1');
        expect(lastCall().url).toMatch(/\/public\/services\/SVC-1\/favorite\/$/);
        expect(lastCall().init.headers.Authorization).toBe('Bearer a.b.c');
    });

    it('reads the signed-in user favorites', async () => {
        global.fetch = vi.fn(() => ok({ favorites: ['SVC-1'] }));
        await expect(api.getFavoriteServices()).resolves.toEqual({ favorites: ['SVC-1'] });
        expect(lastCall().url).toMatch(/\/client\/services\/favorites\/$/);
    });
});
