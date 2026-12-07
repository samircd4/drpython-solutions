import { afterEach, describe, expect, it, vi } from 'vitest';
import { absoluteImageUrl, getSitemapContent, newestDate, STATIC_ROUTES, toSitemapItem } from './sitemap-data';
import { PUBLIC_API_BASE_URL } from './public-fetch';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });

function stubApi(routes) {
    const fetchMock = vi.fn(async (url) => {
        const path = url.replace(PUBLIC_API_BASE_URL, '');
        const handler = routes[path];
        if (!handler) throw new TypeError('fetch failed');
        return handler();
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('toSitemapItem', () => {
    const blog = { key: 'blog', imageFields: ['cover_url', 'featured_image'] };

    it('prefers the slug and falls back to the custom id', () => {
        expect(toSitemapItem(blog, { slug: 'my-post', id: 'BLG-001', title: 'T' }).path).toBe('/blog/my-post');
        expect(toSitemapItem(blog, { id: 'BLG-002', title: 'T' }).path).toBe('/blog/BLG-002');
        expect(toSitemapItem(blog, { title: 'No id' })).toBeNull();
    });

    it('takes updated_at, then published_at, then created_at', () => {
        const all = { id: 'x', updated_at: '2026-03-01T00:00:00Z', published_at: '2026-02-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z' };
        expect(toSitemapItem(blog, all).lastModified.toISOString()).toBe('2026-03-01T00:00:00.000Z');
        expect(toSitemapItem(blog, { ...all, updated_at: null }).lastModified.toISOString()).toBe('2026-02-01T00:00:00.000Z');
        expect(toSitemapItem(blog, { id: 'x', created_at: '2026-01-01T00:00:00Z' }).lastModified.toISOString()).toBe('2026-01-01T00:00:00.000Z');
        expect(toSitemapItem(blog, { id: 'x', updated_at: 'not a date' }).lastModified).toBeUndefined();
    });

    it('keeps only absolute image URLs', () => {
        expect(toSitemapItem(blog, { id: 'x', cover_url: 'https://cdn.example.com/a.png' }).image).toBe('https://cdn.example.com/a.png');
        expect(toSitemapItem(blog, { id: 'x', cover_url: '', featured_image: '/media/b.png' }).image).toBe(`${PUBLIC_API_BASE_URL}/media/b.png`);
        expect(absoluteImageUrl('relative/c.png')).toBeUndefined();
        // The service placeholder is a site asset, not a real cover: left out.
        expect(absoluteImageUrl('/images/service-code.png')).toBeUndefined();
        expect(absoluteImageUrl(null)).toBeUndefined();
    });
});

describe('getSitemapContent', () => {
    it('loads the three public lists with an hourly cache', async () => {
        const fetchMock = stubApi({
            '/public/services/': () => ok([{ id: 'SVC-001', slug: 'scraping', title: 'Scraping' }]),
            '/public/portfolio/': () => ok({ results: [{ id: 'PF-001', title: 'Store' }] }),
            '/public/blog/': () => ok([{ id: 'BLG-001', slug: 'post', title: 'Post' }]),
            '/public/sellers/': () => ok([{ slug: 'jane-doe', name: 'Jane Doe', avatar_url: 'https://api.example.com/media/a.png' }]),
        });
        const content = await getSitemapContent();
        expect(content.failed).toEqual([]);
        expect(content.services.map((i) => i.path)).toEqual(['/services/scraping']);
        expect(content.portfolio.map((i) => i.path)).toEqual(['/portfolio/PF-001']);
        expect(content.blog.map((i) => i.path)).toEqual(['/blog/post']);
        expect(content.sellers).toEqual([
            { path: '/sellers/jane-doe', title: 'Jane Doe', lastModified: undefined, image: 'https://api.example.com/media/a.png' },
        ]);
        expect(fetchMock.mock.calls.every(([, init]) => init.next.revalidate === 3600)).toBe(true);
        // Never the detail endpoints, which count views.
        expect(fetchMock.mock.calls.map(([url]) => url.replace(PUBLIC_API_BASE_URL, '')).sort())
            .toEqual(['/public/blog/', '/public/portfolio/', '/public/sellers/', '/public/services/']);
    });

    it('keeps the other sections when one fails, and retries it on a short window', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const fetchMock = stubApi({
            '/public/services/': () => ok([{ id: 'SVC-001', title: 'S' }]),
            '/public/portfolio/': () => ({ ok: false, status: 502, json: async () => ({}) }),
            '/public/blog/': () => ok([]),
            '/public/sellers/': () => ok([]),
        });
        const content = await getSitemapContent();
        expect(content.failed).toEqual(['portfolio']);
        expect(content.portfolio).toEqual([]);
        expect(content.services).toHaveLength(1);
        const portfolioCalls = fetchMock.mock.calls.filter(([url]) => url.endsWith('/public/portfolio/'));
        expect(portfolioCalls.map(([, init]) => init.next.revalidate)).toEqual([3600, 60]);
    });
});

describe('STATIC_ROUTES and newestDate', () => {
    it('lists every public marketing page once', () => {
        const paths = STATIC_ROUTES.map((r) => r.path);
        expect(new Set(paths).size).toBe(paths.length);
        for (const path of ['/', '/about', '/contact', '/pricing', '/our-process', '/tech-stack', '/start-project', '/services', '/portfolio', '/blog', '/sellers', '/sitemap']) {
            expect(paths).toContain(path);
        }
        expect(paths.some((p) => p.startsWith('/admin') || p.startsWith('/dashboard'))).toBe(false);
    });

    it('returns the newest date or undefined', () => {
        const a = new Date('2026-01-01'), b = new Date('2026-05-01');
        expect(newestDate([{ lastModified: a }, { lastModified: b }, {}])).toBe(b);
        expect(newestDate([])).toBeUndefined();
    });
});
