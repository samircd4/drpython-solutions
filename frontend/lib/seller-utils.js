// Helpers for the public seller directory (/sellers) and profile pages (/sellers/<slug>).

/** Profile URL, or null when the seller has no public page (the API sends a slug only while it's public). */
export function sellerHref(slug) {
    return slug ? `/sellers/${encodeURIComponent(slug)}` : null;
}

/** Up to two initials for an avatar fallback. */
export function sellerInitials(name = '') {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return parts
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join('');
}

/** "4.8" when the seller has reviews, else null (the UI shows "New"). */
export function sellerRating(seller) {
    const count = Number(seller?.reviews_count ?? 0);
    const rating = Number(seller?.rating);
    return count > 0 && rating > 0 ? rating.toFixed(1) : null;
}

/** "Dec 2026" from an ISO date, or ''. */
export function memberSince(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** "3:05 PM" in an IANA timezone, or '' when the zone is missing or unknown. */
export function localTime(timezone, now = new Date()) {
    if (!timezone) return '';
    try {
        return new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(now);
    } catch {
        return '';
    }
}

/** "Asia/Dhaka" → "Dhaka". */
export function timezoneCity(timezone = '') {
    const last = String(timezone).split('/').pop() || '';
    return last.replace(/_/g, ' ');
}

export const SELLER_SORTS = [
    { value: '-rating', label: 'Top rated' },
    { value: '-completed_projects', label: 'Most projects' },
    { value: '-joined_at', label: 'Newest' },
];
export const DEFAULT_SELLER_SORT = '-rating';
// Radix Select can't hold an empty value, so "any level" has a sentinel.
export const ANY_LEVEL = 'any';

/** URLSearchParams → directory filters, ignoring unknown values. */
export function parseSellerFilters(params) {
    const get = (k) => (params?.get?.(k) || '').trim();
    const ordering = get('sort');
    return {
        search: get('q').slice(0, 100),
        skill: get('skill').slice(0, 40),
        level: get('level').slice(0, 50),
        ordering: SELLER_SORTS.some((s) => s.value === ordering) ? ordering : DEFAULT_SELLER_SORT,
    };
}

/** Directory filters → query string (without "?"), leaving defaults out so the URL stays short. */
export function sellerFiltersToQuery(filters) {
    const qs = new URLSearchParams();
    if (filters.search?.trim()) qs.set('q', filters.search.trim());
    if (filters.skill) qs.set('skill', filters.skill);
    if (filters.level) qs.set('level', filters.level);
    if (filters.ordering && filters.ordering !== DEFAULT_SELLER_SORT) qs.set('sort', filters.ordering);
    return qs.toString();
}

/** Language rows from the API ([{ name, level }] or strings) → display strings. */
export function languageLabels(languages = []) {
    if (!Array.isArray(languages)) return [];
    return languages
        .map((l) => {
            if (typeof l === 'string') return l.trim();
            const name = (l?.name || '').trim();
            if (!name) return '';
            return l.level ? `${name} (${String(l.level).toLowerCase()})` : name;
        })
        .filter(Boolean);
}
