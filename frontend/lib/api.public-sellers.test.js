import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const ok = (body) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));

describe('api: public seller profiles', () => {
    beforeEach(() => {
        global.fetch = vi.fn(() => ok([]));
        localStorage.clear();
    });
    afterEach(() => vi.restoreAllMocks());

    const lastCall = () => {
        const [url, init] = global.fetch.mock.calls.at(-1);
        return { url: new URL(String(url)), init: init ?? {} };
    };

    it('lists sellers with only the filters that are set', async () => {
        await api.getPublicSellers();
        expect(lastCall().url.pathname).toBe('/public/sellers/');
        expect(lastCall().url.search).toBe('');

        await api.getPublicSellers({ search: 'scraping', skill: 'Django', level: '', ordering: '-joined_at', other: 'x' });
        const { url } = lastCall();
        expect(Object.fromEntries(url.searchParams)).toEqual({ search: 'scraping', skill: 'Django', ordering: '-joined_at' });
    });

    it('reads facets, one profile and a page of reviews', async () => {
        await api.getPublicSellerFacets();
        expect(lastCall().url.pathname).toBe('/public/sellers/facets/');
        await api.getPublicSeller('jane doe');
        expect(lastCall().url.pathname).toBe('/public/sellers/jane%20doe/');
        await api.getPublicSellerReviews('jane', { page: 2 });
        expect(lastCall().url.pathname).toBe('/public/sellers/jane/reviews/');
        expect(lastCall().url.searchParams.get('page')).toBe('2');
    });

    it('posts a contact message to the seller', async () => {
        await api.contactSeller('jane', { client_name: 'A', title: 'T' });
        const { url, init } = lastCall();
        expect(url.pathname).toBe('/public/sellers/jane/contact/');
        expect(init.method).toBe('POST');
        expect(JSON.parse(init.body)).toEqual({ client_name: 'A', title: 'T' });
    });

    it('filters services, portfolio and blog by seller', async () => {
        await api.getPublicServices({ seller: 'jane' });
        expect(lastCall().url.searchParams.get('seller')).toBe('jane');
        await api.getPortfolioItems({ seller: 'jane' });
        expect(lastCall().url.searchParams.get('seller')).toBe('jane');
        await api.getBlogPosts({ seller: 'jane' });
        expect(lastCall().url.searchParams.get('seller')).toBe('jane');
    });
});
