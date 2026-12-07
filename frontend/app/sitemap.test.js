import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/sitemap-data', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, getSitemapContent: vi.fn() };
});

const { getSitemapContent } = await import('@/lib/sitemap-data');
const { default: sitemap, revalidate } = await import('./sitemap');

const SITE = 'https://drpythonsolutions.com';

afterEach(() => vi.clearAllMocks());

describe('sitemap.xml', () => {
    it('is cached for an hour', () => {
        expect(revalidate).toBe(3600);
    });

    it('lists static pages and items with real dates and images, without priority or changeFrequency', async () => {
        const older = new Date('2026-01-01T00:00:00Z');
        const newer = new Date('2026-04-01T00:00:00Z');
        getSitemapContent.mockResolvedValue({
            failed: [],
            services: [{ path: '/services/scraping', title: 'S', lastModified: older, image: 'https://cdn/x.png' }],
            portfolio: [],
            blog: [
                { path: '/blog/a', title: 'A', lastModified: older },
                { path: '/blog/b', title: 'B', lastModified: newer },
            ],
            sellers: [{ path: '/sellers/jane-doe', title: 'Jane Doe', image: 'https://cdn/j.png' }],
        });
        const entries = await sitemap();
        const byUrl = Object.fromEntries(entries.map((e) => [e.url, e]));

        expect(byUrl[SITE]).toEqual({ url: SITE });
        expect(byUrl[`${SITE}/pricing`]).toEqual({ url: `${SITE}/pricing` });
        expect(byUrl[`${SITE}/blog`].lastModified).toBe(newer);
        expect(byUrl[`${SITE}/services`].lastModified).toBe(older);
        expect(byUrl[`${SITE}/portfolio`].lastModified).toBeUndefined();
        expect(byUrl[`${SITE}/services/scraping`]).toEqual({ url: `${SITE}/services/scraping`, lastModified: older, images: ['https://cdn/x.png'] });
        expect(byUrl[`${SITE}/blog/b`]).toEqual({ url: `${SITE}/blog/b`, lastModified: newer });
        expect(byUrl[`${SITE}/sellers`]).toEqual({ url: `${SITE}/sellers` });
        expect(byUrl[`${SITE}/sellers/jane-doe`]).toEqual({ url: `${SITE}/sellers/jane-doe`, images: ['https://cdn/j.png'] });
        for (const entry of entries) {
            expect(entry).not.toHaveProperty('priority');
            expect(entry).not.toHaveProperty('changeFrequency');
        }
    });

    it('still returns the static pages when the API is down', async () => {
        getSitemapContent.mockResolvedValue({ failed: ['services', 'portfolio', 'blog', 'sellers'], services: [], portfolio: [], blog: [], sellers: [] });
        const urls = (await sitemap()).map((e) => e.url);
        expect(urls).toContain(`${SITE}/services`);
        expect(urls).toContain(`${SITE}/about`);
        expect(urls.some((u) => u.includes('/services/'))).toBe(false);
    });
});
