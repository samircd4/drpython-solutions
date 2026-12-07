// Shared source for app/sitemap.js (XML) and app/sitemap/page.jsx (HTML).
// Server-only: reads the public list endpoints (never the detail endpoints,
// which count views) through the server-safe fetchPublicJson.
import { fetchPublicJson, PUBLIC_API_BASE_URL } from './public-fetch';

export const SITEMAP_REVALIDATE = 3600;
// When a section fails to load, retry within a minute instead of caching the gap for an hour.
export const SITEMAP_RETRY_REVALIDATE = 60;

export const SITEMAP_GROUPS = [
    { key: 'company', title: 'Company' },
    { key: 'services', title: 'Services' },
    { key: 'portfolio', title: 'Portfolio' },
    { key: 'blog', title: 'Blog' },
    { key: 'sellers', title: 'Sellers' },
];

export const STATIC_ROUTES = [
    { path: '/', title: 'Home', group: 'company' },
    { path: '/about', title: 'About', group: 'company' },
    { path: '/our-process', title: 'Our process', group: 'company' },
    { path: '/tech-stack', title: 'Tech stack', group: 'company' },
    { path: '/pricing', title: 'Pricing', group: 'company' },
    { path: '/start-project', title: 'Start a project', group: 'company' },
    { path: '/contact', title: 'Contact', group: 'company' },
    { path: '/sitemap', title: 'Sitemap', group: 'company' },
    { path: '/services', title: 'All services', group: 'services' },
    { path: '/portfolio', title: 'All projects', group: 'portfolio' },
    { path: '/blog', title: 'All articles', group: 'blog' },
    { path: '/sellers', title: 'All sellers', group: 'sellers' },
];

const SECTIONS = [
    { key: 'services', endpoint: '/public/services/', imageFields: ['image', 'cover_image_url'] },
    { key: 'portfolio', endpoint: '/public/portfolio/', imageFields: ['cover_url', 'image', 'cover_image_url'] },
    { key: 'blog', endpoint: '/public/blog/', imageFields: ['cover_url', 'featured_image', 'cover_image_url'] },
    // Only public profiles are listed by the API; a seller has a name, not a title.
    { key: 'sellers', endpoint: '/public/sellers/', imageFields: ['avatar_url'], titleField: 'name' },
];

const DATE_FIELDS = ['updated_at', 'published_at', 'created_at'];

function asArray(data) {
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.results) ? data.results : [];
}

function toDate(value) {
    if (!value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * An absolute image URL for <image:loc>, or undefined. Uploads come back absolute from the API;
 * a bare /media/ path is resolved against it. Other relative paths are site placeholders
 * (e.g. /images/service-code.png on services without a cover) and are left out.
 */
export function absoluteImageUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return undefined;
    const url = value.trim();
    if (/^https?:\/\//i.test(url)) return url;
    if (url.startsWith('//')) return `https:${url}`;
    if (url.startsWith('/media/')) return `${PUBLIC_API_BASE_URL}${url}`;
    return undefined;
}

/** One API row -> `{ path, title, lastModified, image }`, or null when it has no identifier. */
export function toSitemapItem(section, row) {
    const identifier = row?.slug || row?.id;
    if (!identifier) return null;
    const lastModified = DATE_FIELDS.map((field) => toDate(row[field])).find(Boolean);
    const image = section.imageFields.map((field) => absoluteImageUrl(row[field])).find(Boolean);
    return {
        path: `/${section.key}/${encodeURIComponent(identifier)}`,
        title: row[section.titleField || 'title'] || String(identifier),
        lastModified,
        image,
    };
}

async function loadSection(section) {
    try {
        const data = await fetchPublicJson(section.endpoint, { next: { revalidate: SITEMAP_REVALIDATE } });
        return asArray(data).map((row) => toSitemapItem(section, row)).filter(Boolean);
    } catch (error) {
        console.error(`[sitemap] could not load ${section.key}:`, error?.message || error);
        // A fetch with a lower revalidate shortens the whole route's cache window,
        // so the gap is retried soon. Its result is ignored.
        await fetchPublicJson(section.endpoint, { next: { revalidate: SITEMAP_RETRY_REVALIDATE } }).catch(() => {});
        return null;
    }
}

/** `{ services, portfolio, blog, sellers, failed }`. A section that failed to load is `[]` and listed in `failed`. */
export async function getSitemapContent() {
    const results = await Promise.all(SECTIONS.map(loadSection));
    const content = { failed: [] };
    SECTIONS.forEach((section, index) => {
        content[section.key] = results[index] || [];
        if (!results[index]) content.failed.push(section.key);
    });
    return content;
}

/** Newest lastModified in a list, or undefined. */
export function newestDate(items) {
    return items.reduce((newest, item) => (
        item.lastModified && (!newest || item.lastModified > newest) ? item.lastModified : newest
    ), undefined);
}
