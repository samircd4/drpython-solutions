import { z } from 'zod';

// Mirrors apps/users/services.py (slug, skills, languages) and SellerPublicProfileSerializer
// (field lengths). The server checks everything again; these give instant feedback.
export const SLUG_MAX_LENGTH = 60;
export const MAX_SKILLS = 15;
export const MAX_SKILL_LENGTH = 40;
export const MAX_LANGUAGES = 8;
export const BIO_MAX_LENGTH = 3000;
export const LANGUAGE_LEVELS = [
    { value: 'basic', label: 'Basic' },
    { value: 'conversational', label: 'Conversational' },
    { value: 'fluent', label: 'Fluent' },
    { value: 'native', label: 'Native' },
];
export const RESERVED_SELLER_SLUGS = new Set([
    'new', 'edit', 'me', 'admin', 'api', 'search', 'skills', 'facets', 'sellers', 'seller',
    'dashboard', 'settings', 'login', 'logout', 'staff', 'support', 'drpython', 'dr-python',
]);
export const SELLER_STATUSES = [
    { value: 'active', label: 'Active' },
    { value: 'pending', label: 'Pending review' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'suspended', label: 'Suspended' },
];

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Lower-case, hyphenated form of whatever the seller types in the address field. */
export function toSlug(value) {
    return String(value ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/-{2,}/g, '-')
        .slice(0, SLUG_MAX_LENGTH);
}

const slugField = z
    .string()
    .trim()
    .toLowerCase()
    .min(3, `Use 3–${SLUG_MAX_LENGTH} characters.`)
    .max(SLUG_MAX_LENGTH, `Use 3–${SLUG_MAX_LENGTH} characters.`)
    .regex(SLUG_RE, 'Use lowercase letters, numbers and single hyphens, with no hyphen at either end.')
    .refine((v) => !RESERVED_SELLER_SLUGS.has(v), 'That address is reserved. Pick another.');

const languageRow = z.object({
    name: z.string().trim().min(1, 'Name the language.').max(40, 'Keep it under 40 characters.'),
    level: z.enum(LANGUAGE_LEVELS.map((l) => l.value), { message: 'Pick a level.' }),
});

const profileShape = {
    display_name: z.string().trim().max(80, 'Keep it under 80 characters.'),
    title_headline: z.string().trim().max(120, 'Keep it under 120 characters.'),
    bio: z.string().trim().max(BIO_MAX_LENGTH, `Keep it under ${BIO_MAX_LENGTH} characters.`),
    slug: slugField,
    skills: z
        .array(z.string().trim().min(1).max(MAX_SKILL_LENGTH, `Keep each skill under ${MAX_SKILL_LENGTH} characters.`))
        .max(MAX_SKILLS, `Add at most ${MAX_SKILLS} skills.`),
    languages: z
        .array(languageRow)
        .max(MAX_LANGUAGES, `Add at most ${MAX_LANGUAGES} languages.`)
        .refine(
            (rows) => new Set(rows.map((r) => r.name.trim().toLowerCase())).size === rows.length,
            'Each language can only be listed once.',
        ),
};

/** Seller dashboard › Public profile. */
export const sellerProfileSchema = z.object({ ...profileShape, is_public: z.boolean() });

/** Admin › Sellers › Edit. Staff can't opt a seller in (is_public stays the seller's call). */
export const adminSellerSchema = z.object({
    ...profileShape,
    seller_level: z.string().trim().min(1, 'Enter a level.').max(50, 'Keep it under 50 characters.'),
    status: z.enum(SELLER_STATUSES.map((s) => s.value), { message: 'Pick a status.' }),
    hourly_rate: z
        .string()
        .trim()
        .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter an amount like 45 or 45.50.'),
    hidden_by_staff: z.boolean(),
});

export const SELLER_PROFILE_FIELDS = ['display_name', 'title_headline', 'bio', 'slug', 'skills', 'languages', 'is_public'];
export const ADMIN_SELLER_FIELDS = [
    'display_name', 'title_headline', 'bio', 'slug', 'skills', 'languages',
    'seller_level', 'status', 'hourly_rate', 'hidden_by_staff',
];

function baseDefaults(p) {
    return {
        display_name: p?.display_name ?? '',
        title_headline: p?.title_headline ?? '',
        bio: p?.bio ?? '',
        slug: p?.slug ?? '',
        skills: Array.isArray(p?.skills) ? p.skills : [],
        languages: Array.isArray(p?.languages)
            ? p.languages.map((l) => ({ name: l?.name ?? '', level: l?.level ?? 'fluent' }))
            : [],
    };
}

export function sellerProfileDefaults(profile) {
    return { ...baseDefaults(profile), is_public: Boolean(profile?.is_public) };
}

export function adminSellerDefaults(seller) {
    return {
        ...baseDefaults(seller),
        seller_level: seller?.seller_level ?? '',
        status: seller?.status ?? 'active',
        hourly_rate: seller?.hourly_rate != null ? String(seller.hourly_rate) : '0',
        hidden_by_staff: Boolean(seller?.hidden_by_staff),
    };
}

/** Only the fields that differ from `defaults`, so a save never rewrites what didn't change. */
export function changedFields(values, defaults, fields) {
    const changes = {};
    for (const key of fields) {
        if (JSON.stringify(values[key]) !== JSON.stringify(defaults[key])) changes[key] = values[key];
    }
    return changes;
}

/**
 * Why a profile is or isn't on /sellers/<slug>, from the server's `hidden_reason`.
 * `fixable` is true when the seller can change it themselves.
 */
export function visibilityMessage(profile) {
    if (!profile) return null;
    if (profile.is_visible) return { tone: 'live', title: 'Your profile is live', fixable: false };
    const reason = profile.hidden_reason || '';
    if (reason === 'hidden_by_staff') {
        return {
            tone: 'blocked',
            title: 'Hidden by staff',
            description: 'Our team has hidden your profile. Message support to find out why and get it restored.',
            fixable: false,
        };
    }
    if (reason.startsWith('status_')) {
        const status = reason.slice('status_'.length);
        const label = SELLER_STATUSES.find((s) => s.value === status)?.label.toLowerCase() || status;
        return {
            tone: 'blocked',
            title: `Seller account ${label}`,
            description: 'Your profile goes live once your seller account is active.',
            fixable: false,
        };
    }
    if (reason === 'account_inactive') {
        return { tone: 'blocked', title: 'Account deactivated', description: 'Your profile can’t be shown while your account is deactivated.', fixable: false };
    }
    if (reason === 'no_slug') {
        return { tone: 'private', title: 'No profile address', description: 'Choose a profile address, then save.', fixable: true };
    }
    return {
        tone: 'private',
        title: 'Your profile is private',
        description: 'Turn on “Show my profile publicly” and save to list it in the seller directory.',
        fixable: true,
    };
}
