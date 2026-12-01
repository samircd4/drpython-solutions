// Pure helpers for the public service marketplace (listing, detail, order dialog).
// Prices here are display only: checkout is priced server-side from Service.tiers.

export const TIER_KEYS = ['basic', 'standard', 'premium'];

/** "$1,299.00" | "199" | 199 → 1299 / 199. Anything unparseable → 0. */
export function parsePrice(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (value == null) return 0;
    const n = parseFloat(String(value).replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? n : 0;
}

/** 199 → "$199", 199.5 → "$199.50". */
export function formatPrice(value) {
    const n = parsePrice(value);
    return `$${n.toLocaleString('en-US', {
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2,
    })}`;
}

/** Lowest tier price, falling back to the service-level price. */
export function startingPrice(service) {
    if (!service) return 0;
    const tierPrices = TIER_KEYS.map((k) => parsePrice(service.tiers?.[k]?.price)).filter((p) => p > 0);
    if (tierPrices.length) return Math.min(...tierPrices);
    return parsePrice(service.price);
}

/**
 * The admin/seller editor saves {name, description, delivery_time, revisions, features[]};
 * older data used {title, desc, delivery}. Normalise to one shape.
 */
export function normalizeTier(raw, service = {}, key = '') {
    const t = raw || {};
    const revisions = t.revisions ?? null;
    return {
        key,
        title: t.title || t.name || (key ? `${key[0].toUpperCase()}${key.slice(1)}` : 'Package'),
        desc: t.desc || t.description || '',
        delivery: t.delivery || t.delivery_time || service.delivery || '',
        price: parsePrice(t.price ?? service.price),
        revisions: revisions === '' ? null : revisions,
        features: Array.isArray(t.features) ? t.features.filter(Boolean) : [],
    };
}

/** Only the tiers this service actually defines, in basic → premium order. */
export function availableTiers(service) {
    if (!service?.tiers || typeof service.tiers !== 'object') return [];
    return TIER_KEYS.filter((k) => service.tiers[k] && typeof service.tiers[k] === 'object').map((k) =>
        normalizeTier(service.tiers[k], service, k),
    );
}

/** Orders of $100+ pay a 50% deposit (mirrors backend/apps/billing/services.py). */
export const DEPOSIT_THRESHOLD = 100;
export const DEPOSIT_PERCENTAGE = 50;

export function amountDueNow(total) {
    const price = parsePrice(total);
    const isDeposit = price >= DEPOSIT_THRESHOLD;
    return { isDeposit, due: isDeposit ? Math.floor(price * DEPOSIT_PERCENTAGE) / 100 : price };
}

const clampRating = (n) => {
    const v = Number(n);
    return Number.isFinite(v) && v > 0 ? Math.min(5, v) : null;
};

/**
 * One review shape for both sources:
 * - /public/reviews/ rows (`proj_…` project reviews, `svc_…` curated service reviews)
 * - service.clientReviews (curated, with budget/duration/date_text)
 */
export function normalizeServiceReview(r) {
    const id = String(r.id ?? '');
    const isProject = id.startsWith('proj_');
    const name = r.client_name || r.name || r.client?.full_name || 'Client';
    const sub = isProject
        ? {
              communication: clampRating(r.rating_communication),
              quality: clampRating(r.rating_quality),
              timeliness: clampRating(r.rating_timeliness),
          }
        : null;
    return {
        id,
        name,
        initials:
            name
                .split(' ')
                .filter(Boolean)
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase() || 'CL',
        avatar: r.client_avatar || r.avatar || r.image || null,
        rating: clampRating(r.rating),
        text: r.comment || r.text || r.feedback || '',
        date: r.date_text || (r.created_at ? r.created_at.slice(0, 10) : ''),
        budget: r.budget || '',
        duration: r.duration || '',
        image: r.review_image || r.completion_image_url || null,
        subRatings: sub && Object.values(sub).some(Boolean) ? sub : null,
    };
}

/**
 * Merge /public/reviews/ (already contains the curated ServiceReviews as `svc_<id>`)
 * with service.clientReviews, without duplicates. Curated rows add budget/duration/date.
 */
export function mergeServiceReviews(publicReviews = [], clientReviews = []) {
    const curated = new Map((clientReviews || []).map((r) => [`svc_${r.id}`, r]));
    const seen = new Set();
    const merged = [];
    for (const r of publicReviews || []) {
        const extra = curated.get(String(r.id));
        merged.push(normalizeServiceReview(extra ? { ...extra, ...r, date_text: extra.date_text } : r));
        seen.add(String(r.id));
    }
    for (const [key, r] of curated) {
        if (!seen.has(key)) merged.push(normalizeServiceReview({ ...r, id: key }));
    }
    return merged;
}

/** Real average, count and 5→1 star distribution (percent, rounded). */
export function ratingSummary(reviews = []) {
    const rated = reviews.map((r) => r.rating).filter((n) => n != null);
    const count = rated.length;
    const distribution = [5, 4, 3, 2, 1].map((star) => {
        const n = rated.filter((v) => Math.round(v) === star).length;
        return { star, count: n, percent: count ? Math.round((n / count) * 100) : 0 };
    });
    const average = count ? Math.round((rated.reduce((a, b) => a + b, 0) / count) * 10) / 10 : null;
    return { average, count, distribution };
}

/** Cover + gallery as absolute URLs, first image first, no duplicates. */
export function serviceImages(service, toUrl = (u) => u) {
    if (!service) return [];
    const raw = Array.isArray(service.gallery) && service.gallery.length ? service.gallery : [service.image];
    return [...new Set(raw.filter(Boolean).map(toUrl).filter(Boolean))];
}

export function serviceHref(service) {
    return `/services/${encodeURIComponent(service.slug || service.id)}`;
}

// ─── Listing filters ─────────────────────────────────────────────────────────

export const SORT_OPTIONS = ['Recommended', 'Newest', 'Price: low to high', 'Price: high to low', 'Top rated'];
export const DELIVERY_OPTIONS = ['Any delivery', '24 hours', 'Up to 3 days', 'Up to 7 days'];
export const BUDGET_OPTIONS = ['Any budget', 'Under $100', '$100 – $300', '$300 – $1,000', '$1,000+'];
export const ALL_CATEGORIES = 'All categories';

export const DEFAULT_FILTERS = {
    sort: SORT_OPTIONS[0],
    category: ALL_CATEGORIES,
    delivery: DELIVERY_OPTIONS[0],
    budget: BUDGET_OPTIONS[0],
};

/** "3 days" / "24 hours" / "1 week" → days (Infinity when unknown). */
export function deliveryDays(text) {
    if (!text) return Infinity;
    const s = String(text).toLowerCase();
    const n = parseFloat(s.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(n)) return Infinity;
    if (s.includes('hour')) return n / 24;
    if (s.includes('week')) return n * 7;
    if (s.includes('month')) return n * 30;
    return n;
}

const DELIVERY_LIMIT = { '24 hours': 1, 'Up to 3 days': 3, 'Up to 7 days': 7 };

const BUDGET_RANGE = {
    'Under $100': [0, 99.99],
    '$100 – $300': [100, 300],
    '$300 – $1,000': [300, 1000],
    '$1,000+': [1000, Infinity],
};

export function categoriesOf(services = []) {
    return [...new Set(services.map((s) => s.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function filterServices(services = [], { search = '', savedIds = null, filters = DEFAULT_FILTERS } = {}) {
    const q = search.trim().toLowerCase();
    let result = services.filter((s) => {
        if (savedIds && !savedIds.includes(String(s.id))) return false;
        if (q) {
            const hay = `${s.title ?? ''} ${s.seller?.name ?? ''} ${s.category ?? ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        if (filters.category !== ALL_CATEGORIES && s.category !== filters.category) return false;
        const limit = DELIVERY_LIMIT[filters.delivery];
        if (limit && deliveryDays(s.delivery) > limit) return false;
        const range = BUDGET_RANGE[filters.budget];
        if (range) {
            const p = startingPrice(s);
            if (p < range[0] || p > range[1]) return false;
        }
        return true;
    });

    const byPrice = (a, b) => startingPrice(a) - startingPrice(b);
    if (filters.sort === 'Price: low to high') result = [...result].sort(byPrice);
    else if (filters.sort === 'Price: high to low') result = [...result].sort((a, b) => byPrice(b, a));
    else if (filters.sort === 'Newest')
        result = [...result].sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
    else if (filters.sort === 'Top rated')
        result = [...result].sort(
            (a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || (b.reviews_count ?? 0) - (a.reviews_count ?? 0),
        );
    return result;
}

export function isDefaultFilters(filters) {
    return Object.keys(DEFAULT_FILTERS).every((k) => filters[k] === DEFAULT_FILTERS[k]);
}
