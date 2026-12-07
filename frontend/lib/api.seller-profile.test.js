import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const ok = (body) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));

describe('api: seller public profile', () => {
    beforeEach(() => {
        global.fetch = vi.fn(() => ok({}));
        localStorage.clear();
        localStorage.setItem('access_token', 'a.b.c');
    });
    afterEach(() => vi.restoreAllMocks());

    const lastCall = () => {
        const [url, init] = global.fetch.mock.calls.at(-1);
        return { url: String(url), init: init ?? {} };
    };

    it('reads and patches the seller’s own profile', async () => {
        await api.getSellerProfile();
        expect(lastCall().url).toMatch(/\/seller\/profile\/$/);
        expect(lastCall().url).not.toMatch(/\/api\//);

        await api.updateSellerProfile({ slug: 'ada', is_public: true });
        const { url, init } = lastCall();
        expect(url).toMatch(/\/seller\/profile\/$/);
        expect(init.method).toBe('PATCH');
        expect(JSON.parse(init.body)).toEqual({ slug: 'ada', is_public: true });
    });

    it('lists the seller’s profile leads', async () => {
        await api.getSellerLeads();
        expect(lastCall().url).toMatch(/\/seller\/leads\/$/);
    });

    it('lets staff patch a seller by id', async () => {
        await api.updateAdminSeller('SLR-001', { hidden_by_staff: true });
        const { url, init } = lastCall();
        expect(url).toMatch(/\/admin\/sellers\/SLR-001\/$/);
        expect(init.method).toBe('PATCH');
        expect(JSON.parse(init.body)).toEqual({ hidden_by_staff: true });
    });
});
