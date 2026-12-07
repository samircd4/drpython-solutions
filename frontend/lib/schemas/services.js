import { z } from 'zod';
import { MAX_GALLERY_IMAGES, isImageRef } from '@/lib/media';

const startOfToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
};

/** Marketplace order, step 1 (the brief). Price and tier never come from this form. */
export const serviceOrderSchema = z.object({
    name: z.string().trim().min(2, 'Enter your name.').max(150, 'Keep your name under 150 characters.'),
    email: z.string().trim().email('Enter a valid email address.'),
    deadline: z
        .date()
        .optional()
        .refine((d) => !d || d >= startOfToday(), 'Pick today or a later date.'),
    requirements: z
        .string()
        .trim()
        .min(10, 'Add a sentence or two about what you need.')
        .max(5000, 'Keep it under 5,000 characters. You can share files after ordering.'),
});

/** Date → "YYYY-MM-DD" in local time (what the checkout endpoint expects). */
export function toIsoDate(date) {
    if (!date) return undefined;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// ─── Service editor (admin + seller) ─────────────────────────────────────────
// Limits mirror apps/services/services.py and SellerServiceWriteSerializer.

export const TIER_KEYS = ['basic', 'standard', 'premium'];
export const SERVICE_LIMITS = {
    features: 20,
    featureLength: 150,
    badges: 6,
    badgeLength: 40,
    tierFeatures: 20,
    faqs: 20,
    roadmap: 12,
    gallery: MAX_GALLERY_IMAGES,
    maxPrice: 1_000_000,
    maxRevisions: 100,
};
export const DEFAULT_CATEGORIES = ['Development', 'Web Scraping', 'AI & Data', 'Automation'];

const text = (max, label) => z.string().trim().max(max, `Keep ${label} under ${max.toLocaleString('en-US')} characters.`);
const requiredText = (max, label, empty) => text(max, label).min(1, empty);

const stringList = (maxItems, maxLen, noun) =>
    z
        .array(z.string().trim().min(1).max(maxLen, `Keep each ${noun} under ${maxLen} characters.`))
        .max(maxItems, `Add at most ${maxItems} ${noun}s.`);

// Images are uploaded, never typed, so a bad value means a broken stored image, not a typo.
export const IMAGE_REF_ERROR = "This image can't be used. Upload it again or remove it.";
const imageRef = z
    .string()
    .trim()
    .max(500, 'Keep image URLs under 500 characters.')
    .refine(isImageRef, IMAGE_REF_ERROR);

/** "1,299.5" → 1299.5; anything else → NaN. */
export const parseDollars = (v) => {
    const s = String(v ?? '').replace(/[$,\s]/g, '');
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};

const tierSchema = z
    .object({
        enabled: z.boolean(),
        name: z.string().trim().max(60, 'Keep the name under 60 characters.'),
        price: z.string().trim(),
        delivery_time: z.string().trim().max(100, 'Keep it under 100 characters.'),
        revisions: z.string().trim(),
        // Older listings stored text ("Unlimited"); kept only to ask for a number instead of saving 0.
        legacy_revisions: z.string().optional(),
        description: z.string().trim().max(500, 'Keep the description under 500 characters.'),
        features: stringList(SERVICE_LIMITS.tierFeatures, SERVICE_LIMITS.featureLength, 'feature'),
    })
    .superRefine((t, ctx) => {
        if (!t.enabled) return; // switched-off packages aren't sent
        const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
        if (!t.name) issue('name', 'Name this package.');
        const price = parseDollars(t.price);
        if (!t.price) issue('price', 'Enter a price.');
        else if (Number.isNaN(price)) issue('price', 'Enter a price in dollars, like 299 or 49.50.');
        else if (price <= 0) issue('price', 'The price must be more than $0.');
        else if (price > SERVICE_LIMITS.maxPrice) issue('price', 'The price must be $1,000,000 or less.');
        else if (Math.round(price * 100) !== price * 100) issue('price', 'Use at most 2 decimal places.');
        if (!t.delivery_time) issue('delivery_time', 'Say how long delivery takes.');
        if (t.revisions === '' && t.legacy_revisions) {
            issue('revisions', `This package said “${t.legacy_revisions}”. Enter a number from 0 to ${SERVICE_LIMITS.maxRevisions}.`);
        } else if (t.revisions !== '') {
            const n = Number(t.revisions);
            if (!Number.isInteger(n) || n < 0 || n > SERVICE_LIMITS.maxRevisions) {
                issue('revisions', `Use a whole number from 0 to ${SERVICE_LIMITS.maxRevisions}.`);
            }
        }
    });

export const serviceSchema = z
    .object({
        title: requiredText(255, 'the title', 'Add a title.'),
        category_name: requiredText(100, 'the category', 'Pick a category.'),
        delivery_time: requiredText(100, 'the delivery time', 'Say how long delivery usually takes.'),
        description: text(500, 'the summary'),
        long_description: text(20000, 'the description'),
        features: stringList(SERVICE_LIMITS.features, SERVICE_LIMITS.featureLength, 'highlight'),
        badges: stringList(SERVICE_LIMITS.badges, SERVICE_LIMITS.badgeLength, 'badge'),
        faqs: z
            .array(
                z.object({
                    q: requiredText(300, 'the question', 'Write the question.'),
                    a: requiredText(3000, 'the answer', 'Write the answer.'),
                }),
            )
            .max(SERVICE_LIMITS.faqs, `Add at most ${SERVICE_LIMITS.faqs} questions.`),
        roadmap: z
            .array(
                z.object({
                    title: requiredText(150, 'the step title', 'Name this step.'),
                    desc: text(1000, 'the step description'),
                }),
            )
            .max(SERVICE_LIMITS.roadmap, `Add at most ${SERVICE_LIMITS.roadmap} steps.`),
        tiers: z.object({ basic: tierSchema, standard: tierSchema, premium: tierSchema }),
        cover_image_url: z
            .string()
            .trim()
            .max(500, 'Keep image URLs under 500 characters.')
            .refine((v) => v === '' || isImageRef(v), IMAGE_REF_ERROR),
        gallery: z.array(imageRef).max(SERVICE_LIMITS.gallery, `Add at most ${SERVICE_LIMITS.gallery} gallery images.`),
        is_published: z.boolean(),
        is_featured: z.boolean(),
    })
    .superRefine((v, ctx) => {
        if (!TIER_KEYS.some((k) => v.tiers[k].enabled)) {
            ctx.addIssue({ code: 'custom', path: ['tiers', 'basic', 'enabled'], message: 'Offer at least one package.' });
        }
    });

const emptyTier = (key, revisions) => ({
    enabled: true,
    name: key[0].toUpperCase() + key.slice(1),
    price: '',
    delivery_time: '',
    revisions: String(revisions),
    description: '',
    features: [],
});

export const emptyService = {
    title: '',
    category_name: '',
    delivery_time: '',
    description: '',
    long_description: '',
    features: [],
    badges: [],
    faqs: [],
    roadmap: [],
    tiers: { basic: emptyTier('basic', 1), standard: emptyTier('standard', 2), premium: emptyTier('premium', 3) },
    cover_image_url: '',
    gallery: [],
    is_published: true,
    is_featured: false,
};

const strings = (list) => (Array.isArray(list) ? list.map((s) => String(s ?? '').trim()).filter(Boolean) : []);

/** Stored revisions → form: 2 → "2", "2 Revisions" → "2"; other text ("Unlimited") → "" plus legacy_revisions. */
function revisionsToForm(value) {
    if (value == null || value === '') return { revisions: '' };
    const text = String(value).trim();
    const lead = text.match(/^(\d+)(?!\d)/);
    if (lead) return { revisions: lead[1] };
    return { revisions: '', legacy_revisions: text };
}

/** A stored tier (current or legacy keys) → form values. A missing tier is switched off. */
function tierToForm(raw, key) {
    if (!raw || typeof raw !== 'object') return { ...emptyTier(key, ''), enabled: false, revisions: '' };
    const price = raw.price ?? '';
    return {
        enabled: true,
        name: String(raw.name || raw.title || ''),
        price: price === '' || price == null ? '' : String(price).replace(/[$,\s]/g, ''),
        delivery_time: String(raw.delivery_time || raw.delivery || ''),
        ...revisionsToForm(raw.revisions),
        description: String(raw.description || raw.desc || ''),
        features: strings(raw.features),
    };
}

/**
 * A service from GET /admin/services/{id}/ or /seller/services/{id}/ → form values.
 * The read serializer renames some fields (category, delivery, longDescription); the old
 * editor read the write names and wiped them on every save.
 */
export function toServiceFormValues(service) {
    if (!service) return structuredClone(emptyService);
    const tiers = service.tiers && typeof service.tiers === 'object' ? service.tiers : {};
    return {
        title: service.title ?? '',
        category_name: service.category_name ?? service.category ?? '',
        delivery_time: service.delivery_time ?? service.delivery ?? '',
        description: service.description ?? '',
        long_description: service.long_description ?? service.longDescription ?? '',
        features: strings(service.features),
        badges: strings(service.badges),
        faqs: (Array.isArray(service.faqs) ? service.faqs : [])
            .filter((f) => f && typeof f === 'object')
            .map((f) => ({ q: String(f.q ?? ''), a: String(f.a ?? '') })),
        roadmap: (Array.isArray(service.roadmap) ? service.roadmap : [])
            .filter((s) => s && typeof s === 'object')
            .map((s) => ({ title: String(s.title ?? ''), desc: String(s.desc ?? '') })),
        tiers: Object.fromEntries(TIER_KEYS.map((k) => [k, tierToForm(tiers[k], k)])),
        cover_image_url: service.cover_image_url ?? '',
        gallery: strings(service.gallery).filter((u) => !u.startsWith('blob:')),
        is_published: Boolean(service.is_published ?? true),
        is_featured: Boolean(service.is_featured),
    };
}

/** Form values → write payload. Switched-off packages are left out; publishing, featured and badges only for staff. */
export function toServicePayload(values, { canCurate = false } = {}) {
    const tiers = {};
    for (const key of TIER_KEYS) {
        const t = values.tiers[key];
        if (!t.enabled) continue;
        tiers[key] = {
            name: t.name,
            price: parseDollars(t.price),
            delivery_time: t.delivery_time,
            revisions: t.revisions === '' ? 0 : Number(t.revisions),
            description: t.description,
            features: t.features,
        };
    }
    const payload = {
        title: values.title,
        category_name: values.category_name,
        delivery_time: values.delivery_time,
        description: values.description,
        long_description: values.long_description,
        features: values.features,
        faqs: values.faqs,
        roadmap: values.roadmap,
        tiers,
        cover_image_url: values.cover_image_url,
        gallery: values.gallery,
    };
    // Sellers don't publish: staff approval does (POST /admin/services/{id}/review/).
    if (canCurate) {
        payload.is_published = values.is_published;
        payload.is_featured = values.is_featured;
        payload.badges = values.badges;
    }
    return payload;
}

/**
 * DRF 400 body → [path, message] pairs for form.setError. Tier errors are nested
 * ({tiers: {basic: {price: [...]}}}); list errors land on the list itself.
 */
export function serviceErrorPaths(data) {
    const first = (m) => (Array.isArray(m) ? String(m[0]) : typeof m === 'string' ? m : null);
    const out = [];
    for (const [field, msg] of Object.entries(data ?? {})) {
        if (field === 'tiers' && msg && !Array.isArray(msg) && typeof msg === 'object') {
            for (const [key, errs] of Object.entries(msg)) {
                if (!TIER_KEYS.includes(key) || !errs || typeof errs !== 'object' || Array.isArray(errs)) continue;
                for (const [f, m] of Object.entries(errs)) {
                    if (first(m)) out.push([`tiers.${key}.${f === 'non_field_errors' ? 'name' : f}`, first(m)]);
                }
            }
        } else if (field === 'tiers') {
            if (first(msg)) out.push(['tiers.basic.enabled', first(msg)]);
        } else if (field in emptyService && first(msg)) {
            out.push([field, first(msg)]);
        }
    }
    return out;
}

/** Staff "Request changes" note, shown to the seller. */
export const reviewNoteSchema = z.object({
    note: z
        .string()
        .trim()
        .min(1, 'Tell the seller what to change.')
        .max(2000, 'Keep the note under 2,000 characters.'),
});
