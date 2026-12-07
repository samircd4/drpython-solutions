import { SITE_URL } from '@/lib/site';
import { getSitemapContent, newestDate, STATIC_ROUTES } from '@/lib/sitemap-data';

// Cached; rebuilt at most hourly (sooner when a section failed to load, see lib/sitemap-data.js).
// Kept a literal: Next needs it statically analyzable. Same value as SITEMAP_REVALIDATE.
export const revalidate = 3600;

// The list page of each section changes when its newest item does.
const LIST_SECTION = { '/services': 'services', '/portfolio': 'portfolio', '/blog': 'blog', '/sellers': 'sellers' };

function entry(path, lastModified, image) {
    return {
        url: path === '/' ? SITE_URL : `${SITE_URL}${path}`,
        ...(lastModified ? { lastModified } : {}),
        ...(image ? { images: [image] } : {}),
    };
}

export default async function sitemap() {
    const content = await getSitemapContent();

    const staticEntries = STATIC_ROUTES.map(({ path }) => (
        entry(path, LIST_SECTION[path] ? newestDate(content[LIST_SECTION[path]]) : undefined)
    ));

    const itemEntries = ['services', 'portfolio', 'blog', 'sellers'].flatMap((key) => (
        content[key].map((item) => entry(item.path, item.lastModified, item.image))
    ));

    return [...staticEntries, ...itemEntries];
}
