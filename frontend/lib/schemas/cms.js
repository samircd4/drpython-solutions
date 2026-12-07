import { z } from 'zod';
import { MAX_GALLERY_IMAGES } from '@/lib/media';

/** Portfolio categories, matching PortfolioItem.CATEGORY_CHOICES. */
export const PORTFOLIO_CATEGORIES = [
    { value: 'web_scraping', label: 'Web scraping' },
    { value: 'ecommerce', label: 'E-commerce' },
    { value: 'api_automation', label: 'API & automation' },
];

/** "Hello, World!" → "hello-world". Mirrors what the editor suggests while an entry is new. */
export const slugify = (text) =>
    String(text ?? '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/[\s-]+/g, '-')
        .replace(/^-|-$/g, '');

const optionalUrl = (max) =>
    z
        .string()
        .trim()
        .max(max, `Keep it under ${max} characters.`)
        .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'Enter a full URL starting with https://, or leave it empty.');

// Django SlugField: letters, numbers, hyphens, underscores. Blank → the server builds one from the title.
const slug = z
    .string()
    .trim()
    .max(255, 'Keep the slug under 255 characters.')
    .regex(/^[-a-zA-Z0-9_]*$/, 'Use letters, numbers and hyphens only.');

export { MAX_GALLERY_IMAGES };

const httpUrl = z
    .string()
    .trim()
    .max(500, 'Keep image URLs under 500 characters.')
    .regex(/^https?:\/\/\S+$/i, 'Use a full image URL starting with https://.');

const shared = {
    title: z.string().trim().min(1, 'Add a title.').max(255, 'Keep the title under 255 characters.'),
    slug,
    tags: z.array(z.string().trim().min(1).max(100, 'Keep tag names under 100 characters.')),
    content_markdown: z.string().trim().min(1, 'Write the content first.'),
    cover_image_url: optionalUrl(500),
    gallery: z.array(httpUrl).max(MAX_GALLERY_IMAGES, `Add at most ${MAX_GALLERY_IMAGES} gallery images.`),
};

/** Rename-tag dialog. Uniqueness (case-insensitive) is checked by the API. */
export const tagNameSchema = z.object({
    name: z.string().trim().min(1, 'Enter a tag name.').max(100, 'Keep tag names under 100 characters.'),
});

export const portfolioSchema = z.object({
    ...shared,
    category: z.enum(PORTFOLIO_CATEGORIES.map((c) => c.value), { message: 'Pick a category.' }),
    client_name: z.string().trim().max(100, 'Keep it under 100 characters.'),
    description: z.string().trim().max(500, 'Keep the card summary under 500 characters.'),
    impact_metric: z.string().trim().max(150, 'Keep it under 150 characters.'),
    live_url: optionalUrl(200),
    github_url: optionalUrl(200),
    is_published: z.boolean(),
});

export const blogPostSchema = z.object({
    ...shared,
    published: z.boolean(),
});

/** Seller blog posts: tags are named freely and created on save, so the API caps them (10, 50 chars). */
export const MAX_SELLER_TAGS = 10;
export const sellerBlogPostSchema = blogPostSchema.extend({
    tags: z
        .array(z.string().trim().min(1).max(50, 'Keep tag names under 50 characters.'))
        .max(MAX_SELLER_TAGS, `Add at most ${MAX_SELLER_TAGS} tags.`),
});

export const emptyPortfolio = {
    title: '',
    slug: '',
    tags: [],
    content_markdown: '',
    cover_image_url: '',
    gallery: [],
    category: 'web_scraping',
    client_name: '',
    description: '',
    impact_metric: '',
    live_url: '',
    github_url: '',
    is_published: true,
};

export const emptyBlogPost = {
    title: '',
    slug: '',
    tags: [],
    content_markdown: '',
    cover_image_url: '',
    gallery: [],
    published: false,
};

const tagNames = (tags) => (tags ?? []).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean);

/** API record → form values. */
export function toFormValues(kind, item) {
    const base = kind === 'portfolio' ? emptyPortfolio : emptyBlogPost;
    if (!item) return { ...base, tags: [] };
    const values = {};
    for (const key of Object.keys(base)) {
        const v = item[key];
        values[key] = typeof base[key] === 'boolean' ? Boolean(v) : v ?? base[key];
    }
    values.tags = tagNames(item.tags);
    values.gallery = Array.isArray(item.gallery) ? item.gallery.filter(Boolean) : [];
    return values;
}

/**
 * Form values → write payload. Empty optional URLs become null (the model allows null),
 * and a blank slug is left out so the server generates one.
 */
export function toPayload(kind, values) {
    const payload = { ...values };
    if (!payload.slug) delete payload.slug;
    if (kind === 'portfolio') {
        for (const key of ['live_url', 'github_url', 'impact_metric']) {
            if (payload[key] === '') payload[key] = null;
        }
        if (!payload.client_name) delete payload.client_name; // model default: "Confidential Client"
    }
    return payload;
}
