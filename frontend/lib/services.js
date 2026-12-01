// Server-safe service fetchers (sitemap, generateMetadata). Client components use the
// `api` object + hooks/usePublicServices.js instead. Saved services: lib/saved-services.js.
import { fetchPublicJson } from './public-fetch';

export async function fetchPublicServices(params = {}) {
    const searchParams = new URLSearchParams();
    if (params.category && params.category !== 'All') searchParams.append('category', params.category);
    if (params.search) searchParams.append('search', params.search);
    if (params.featured) searchParams.append('featured', 'true');

    const qs = searchParams.toString();
    const data = await fetchPublicJson(`/public/services/${qs ? `?${qs}` : ''}`);
    return Array.isArray(data) ? data : data.results || [];
}

export function fetchPublicServiceByIdentifier(identifier, fetchOptions = { cache: 'no-store' }) {
    return fetchPublicJson(`/public/services/${encodeURIComponent(identifier)}/`, fetchOptions);
}
