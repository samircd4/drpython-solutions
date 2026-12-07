// Server-safe GET for public API endpoints (sitemap, generateMetadata, server components).
// `request()` in lib/api.js reads localStorage/document and is browser-only; client
// components use the `api` object + TanStack Query hooks instead.

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== 'undefined') {
        const host = window.location.hostname;
        if (host === 'drpythonsolutions.com' || host === 'www.drpythonsolutions.com') {
            return 'https://api.drpythonsolutions.com';
        }
    }
    return 'http://localhost:8000';
};

export const PUBLIC_API_BASE_URL = getApiBaseUrl().replace(/\/$/, '');

/** GET `${API}${path}` and parse JSON. Throws an Error with `.status` on non-2xx. */
export async function fetchPublicJson(path, fetchOptions = { cache: 'no-store' }) {
    const res = await fetch(`${PUBLIC_API_BASE_URL}${path}`, fetchOptions);
    if (!res.ok) {
        const err = new Error(`GET ${path} failed: HTTP ${res.status}`);
        err.status = res.status;
        throw err;
    }
    return res.json();
}

/** One published portfolio item by id or slug. */
export function fetchPublicPortfolioItem(identifier, fetchOptions) {
    return fetchPublicJson(`/public/portfolio/${encodeURIComponent(identifier)}/`, fetchOptions);
}

/** One public seller profile by slug. */
export function fetchPublicSeller(slug, fetchOptions) {
    return fetchPublicJson(`/public/sellers/${encodeURIComponent(slug)}/`, fetchOptions);
}
