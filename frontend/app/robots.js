import { IS_PRODUCTION_SITE, SITE_URL } from '@/lib/site';

// Private areas: never crawled. /admin/login and /admin/register also send noindex.
const PRIVATE_PATHS = ['/admin', '/dashboard'];

// Named so their rules stay explicit; AI search and answer bots are welcome (see public/llms.txt).
const AGENTS = ['*', 'OAI-SearchBot', 'GPTBot', 'Googlebot', 'Bingbot'];

export default function robots() {
    if (!IS_PRODUCTION_SITE) {
        // Staging and local builds must never be indexed.
        return { rules: { userAgent: '*', disallow: '/' } };
    }
    return {
        rules: AGENTS.map((userAgent) => ({ userAgent, allow: '/', disallow: PRIVATE_PATHS })),
        sitemap: `${SITE_URL}/sitemap.xml`,
    };
}
