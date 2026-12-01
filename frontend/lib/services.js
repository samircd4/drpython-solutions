// Server-safe fetchers (sitemap, generateMetadata). Client components use the
// `api` object + hooks/usePublicServices.js instead. Saved services: lib/saved-services.js.

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined") {
        const host = window.location.hostname;
        if (host === "drpythonsolutions.com" || host === "www.drpythonsolutions.com") {
            return "https://api.drpythonsolutions.com";
        }
    }
    return "http://localhost:8000";
};

const API_BASE_URL = getApiBaseUrl().replace(/\/$/, "");

export async function fetchPublicServices(params = {}) {
    const searchParams = new URLSearchParams();
    if (params.category && params.category !== 'All') {
        searchParams.append('category', params.category);
    }
    if (params.search) {
        searchParams.append('search', params.search);
    }
    if (params.featured) {
        searchParams.append('featured', 'true');
    }

    const queryString = searchParams.toString();
    const url = `${API_BASE_URL}/public/services/${queryString ? '?' + queryString : ''}`;
    const res = await fetch(url, { cache: 'no-store' });

    if (!res.ok) {
        throw new Error(`Failed to fetch services from backend: HTTP ${res.status}`);
    }

    const data = await res.json();
    return Array.isArray(data) ? data : data.results || [];
}

export async function fetchPublicServiceByIdentifier(identifier, fetchOptions = { cache: 'no-store' }) {
    const url = `${API_BASE_URL}/public/services/${encodeURIComponent(identifier)}/`;
    const res = await fetch(url, fetchOptions);

    if (!res.ok) {
        throw new Error(`Failed to fetch service detail from backend: HTTP ${res.status}`);
    }

    return await res.json();
}
