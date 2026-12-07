import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadRobots(siteUrl) {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', siteUrl);
    return (await import('./robots')).default();
}

afterEach(() => vi.unstubAllEnvs());

describe('robots', () => {
    it('lets production be crawled except the private areas, and points at the sitemap', async () => {
        for (const siteUrl of ['', 'https://drpythonsolutions.com', 'https://drpythonsolutions.com/']) {
            const robots = await loadRobots(siteUrl);
            expect(robots.sitemap).toBe('https://drpythonsolutions.com/sitemap.xml');
            expect(robots.rules.map((r) => r.userAgent)).toEqual(['*', 'OAI-SearchBot', 'GPTBot', 'Googlebot', 'Bingbot']);
            for (const rule of robots.rules) {
                expect(rule.allow).toBe('/');
                expect(rule.disallow).toEqual(['/admin', '/dashboard']);
            }
        }
    });

    it('blocks every crawler on staging and local builds', async () => {
        for (const siteUrl of ['http://localhost:3000', 'https://staging.drpythonsolutions.com']) {
            const robots = await loadRobots(siteUrl);
            expect(robots).toEqual({ rules: { userAgent: '*', disallow: '/' } });
        }
    });
});
