'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { uploadErrorMessage } from '@/lib/media';
import { queryKeys } from '@/lib/query-keys';
import { sellerBlogPostSchema } from '@/lib/schemas/cms';
import { toList } from '@/lib/to-list';

/**
 * Admin CMS: portfolio case studies and journal (blog) posts.
 * `kind` is 'portfolio' or 'blog'. The two differ in endpoint and in the name of the
 * published flag (`is_published` vs `published`).
 */
export const CMS = {
    portfolio: {
        key: queryKeys.admin.cms.portfolio,
        list: () => api.getAdminPortfolioItems(),
        get: (id) => api.getAdminPortfolioItem(id),
        create: (data) => api.createAdminPortfolioItem(data),
        update: (id, data) => api.updateAdminPortfolioItem(id, data),
        remove: (id) => api.deleteAdminPortfolioItem(id),
        publishedField: 'is_published',
        noun: 'Case study',
        tab: 'portfolio',
        publicPath: (item) => `/portfolio/${item.slug || item.id}`,
        listHref: '/admin/cms',
        listLabel: 'Portfolio',
        newHref: '/admin/cms/portfolio/new',
        editHref: (id) => `/admin/cms/portfolio/${encodeURIComponent(id)}/edit`,
        tagsField: 'tags',
    },
    blog: {
        key: queryKeys.admin.cms.blog,
        list: () => api.getAdminBlogPosts(),
        get: (id) => api.getAdminBlogPost(id),
        create: (data) => api.createAdminBlogPost(data),
        update: (id, data) => api.updateAdminBlogPost(id, data),
        remove: (id) => api.deleteAdminBlogPost(id),
        publishedField: 'published',
        noun: 'Post',
        tab: 'journal',
        publicPath: (item) => `/blog/${item.slug || item.id}`,
        listHref: '/admin/cms?tab=journal',
        listLabel: 'Journal',
        newHref: '/admin/cms/blog/new',
        editHref: (id) => `/admin/cms/blog/${encodeURIComponent(id)}/edit`,
        tagsField: 'tags',
    },
};

/**
 * The same editor in the seller dashboard, over the seller's own entries (`/seller/…`).
 * Sellers can't manage TechTags (staff-only endpoints), so:
 * - portfolio: the editor's tag list is saved as the free-text `technologies` field, which the
 *   public pages show when there are no tags;
 * - blog: tags are sent by name and the API creates the missing ones (max 10, 50 chars each);
 *   `GET /seller/tags/` feeds the suggestions so existing tags get reused.
 */
export const SELLER_CMS = {
    portfolio: {
        key: queryKeys.seller.portfolio,
        list: () => api.getSellerPortfolio(),
        get: (id) => api.getSellerPortfolioItem(id),
        create: (data) => api.createSellerPortfolio(data),
        update: (id, data) => api.updateSellerPortfolio(id, data),
        remove: (id) => api.deleteSellerPortfolio(id),
        publishedField: 'is_published',
        noun: 'Case study',
        publicPath: (item) => `/portfolio/${item.slug || item.id}`,
        listHref: '/dashboard/portfolio',
        listLabel: 'My portfolio',
        newHref: '/dashboard/portfolio/new',
        editHref: (id) => `/dashboard/portfolio/${encodeURIComponent(id)}/edit`,
        tagsField: 'technologies',
    },
    blog: {
        key: queryKeys.seller.blog,
        list: () => api.getSellerBlog(),
        get: (id) => api.getSellerBlogPost(id),
        create: (data) => api.createSellerBlog(data),
        update: (id, data) => api.updateSellerBlog(id, data),
        remove: (id) => api.deleteSellerBlog(id),
        publishedField: 'published',
        noun: 'Article',
        publicPath: (item) => `/blog/${item.slug || item.id}`,
        listHref: '/dashboard/blog',
        listLabel: 'My articles',
        newHref: '/dashboard/blog/new',
        editHref: (id) => `/dashboard/blog/${encodeURIComponent(id)}/edit`,
        tagsField: 'tags',
        schema: sellerBlogPostSchema,
    },
};

/** Config for `kind` ('portfolio' | 'blog') in `scope` ('admin' | 'seller'); undefined if unknown. */
export const cmsConfig = (kind, scope = 'admin') => (scope === 'seller' ? SELLER_CMS : CMS)[kind];

/** Every entry of one kind in a scope (the seller scope lists only the seller's own). */
export function useCmsList(kind, scope = 'admin') {
    const cfg = cmsConfig(kind, scope);
    return useQuery({ queryKey: cfg.key, queryFn: cfg.list, select: toList });
}

export const useAdminCmsList = (kind) => useCmsList(kind, 'admin');

/** The list page URL that shows this kind's tab. */
export const cmsListHref = (kind) => (kind === 'blog' ? '/admin/cms?tab=journal' : '/admin/cms');
export const cmsNewHref = (kind) => `/admin/cms/${kind}/new`;
export const cmsEditHref = (kind, id) => `/admin/cms/${kind}/${encodeURIComponent(id)}/edit`;

/** One entry for the edit page. Keyed under the list key, so list invalidations refresh it too. */
export function useCmsEntry(kind, id, scope = 'admin') {
    const cfg = cmsConfig(kind, scope);
    return useQuery({
        queryKey: [...(cfg?.key ?? [scope, 'cms', 'unknown']), String(id)],
        queryFn: () => cfg.get(id),
        enabled: Boolean(cfg && id),
        // A 404 (deleted, or someone else's entry) won't change on retry.
        retry: (count, err) => err?.status !== 404 && count < 1,
    });
}

export const useAdminCmsEntry = (kind, id) => useCmsEntry(kind, id, 'admin');

export function useAdminTags({ enabled = true } = {}) {
    return useQuery({ queryKey: queryKeys.admin.cms.tags, queryFn: () => api.getAdminTags(), select: toList, enabled });
}

/** Tag names a seller can pick from (read-only; new names typed in the editor are created on save). */
export function useSellerTags({ enabled = true } = {}) {
    return useQuery({ queryKey: queryKeys.seller.tags, queryFn: () => api.getSellerTags(), select: toList, enabled });
}

/**
 * Tags are sent by name and must already exist (SlugRelatedField). Create the missing ones
 * first, matching existing names case-insensitively so "django" reuses "Django".
 */
async function resolveTags(names, existing) {
    const byLower = new Map(existing.map((t) => [t.name.toLowerCase(), t.name]));
    const out = [];
    for (const raw of names) {
        const name = raw.trim();
        if (!name) continue;
        const found = byLower.get(name.toLowerCase());
        if (found) {
            if (!out.includes(found)) out.push(found);
            continue;
        }
        const created = await api.createAdminTag(name);
        byLower.set(created.name.toLowerCase(), created.name);
        out.push(created.name);
    }
    return out;
}

/**
 * Create (`id` empty) or update an entry. `payload.tags` holds tag names, new ones included.
 * Admin creates missing tags first; the seller scope sends the names as they are, under
 * `cfg.tagsField` (`technologies` for portfolio, `tags` for blog; see SELLER_CMS).
 */
export function useSaveCmsEntry(kind, scope = 'admin') {
    const qc = useQueryClient();
    const cfg = cmsConfig(kind, scope);
    return useMutation({
        mutationFn: async ({ id, payload }) => {
            if (scope === 'seller') {
                const { tags, ...rest } = payload;
                const body = { ...rest, [cfg.tagsField]: tags ?? [] };
                return id ? cfg.update(id, body) : cfg.create(body);
            }
            const existing = toList(await qc.ensureQueryData({ queryKey: queryKeys.admin.cms.tags, queryFn: () => api.getAdminTags() }));
            const tags = await resolveTags(payload.tags ?? [], existing);
            const body = { ...payload, tags };
            return id ? cfg.update(id, body) : cfg.create(body);
        },
        onSuccess: (_data, { id }) => {
            toast.success(id ? `${cfg.noun} saved` : `${cfg.noun} created`);
        },
        onSettled: () => {
            // Tags may have been created even when the entry failed to save.
            qc.invalidateQueries({ queryKey: cfg.key });
            if (scope === 'admin') qc.invalidateQueries({ queryKey: queryKeys.admin.cms.tags });
            else {
                qc.invalidateQueries({ queryKey: queryKeys.seller.stats });
                if (cfg.tagsField === 'tags') qc.invalidateQueries({ queryKey: queryKeys.seller.tags });
            }
        },
    });
}

/** Publish / unpublish from the table, updated optimistically and rolled back on error. */
export function useToggleCmsPublished(kind, scope = 'admin') {
    const qc = useQueryClient();
    const cfg = cmsConfig(kind, scope);
    const field = cfg.publishedField;
    return useMutation({
        mutationFn: ({ id, value }) => cfg.update(id, { [field]: value }),
        onMutate: async ({ id, value }) => {
            await qc.cancelQueries({ queryKey: cfg.key });
            const previous = qc.getQueryData(cfg.key);
            qc.setQueryData(cfg.key, (old) => {
                if (!old) return old;
                const patch = (list) => list.map((e) => (e.id === id ? { ...e, [field]: value } : e));
                return Array.isArray(old) ? patch(old) : { ...old, results: patch(old.results ?? []) };
            });
            return { previous };
        },
        onError: (err, _vars, ctx) => {
            qc.setQueryData(cfg.key, ctx?.previous);
            toast.error(err?.message || 'Could not change the status');
        },
        onSuccess: (_d, { value }) => toast.success(value ? `${cfg.noun} published` : `${cfg.noun} moved to draft`),
        onSettled: () => qc.invalidateQueries({ queryKey: cfg.key }),
    });
}

export function useDeleteCmsEntry(kind, scope = 'admin') {
    const qc = useQueryClient();
    const cfg = cmsConfig(kind, scope);
    return useMutation({
        mutationFn: (id) => cfg.remove(id),
        onSuccess: () => {
            toast.success(`${cfg.noun} deleted`);
            qc.invalidateQueries({ queryKey: cfg.key });
            if (scope === 'seller') qc.invalidateQueries({ queryKey: queryKeys.seller.stats });
        },
        onError: (err) => toast.error(err?.message || `Could not delete the ${cfg.noun.toLowerCase()}`),
    });
}

/**
 * Upload an image and resolve to its absolute URL. `cover_image_url` is a URLField, so the
 * relative `/media/...` path the endpoint also returns would be rejected on save.
 */
export function useUploadCmsImage() {
    return useMutation({
        mutationFn: async (file) => {
            const res = await api.uploadCMSImage(file);
            const url = res?.image_url || res?.abs_url || res?.url || res?.file_url;
            if (!url) throw new Error('The server did not return an image URL.');
            return url;
        },
        onError: (err) => toast.error(uploadErrorMessage(err)),
    });
}

// ─── Comment moderation ─────────────────────────────────────────────────────────

/** Every comment on a blog post (hidden ones included). Pass null to skip. */
export function useAdminComments(postId) {
    return useQuery({
        queryKey: queryKeys.admin.cms.comments(postId),
        queryFn: () => api.getAdminBlogComments(postId),
        select: toList,
        enabled: Boolean(postId),
    });
}

/** Hide / show a comment, updated optimistically. Refreshes the Journal counts afterwards. */
export function useSetCommentApproved(postId) {
    const qc = useQueryClient();
    const key = queryKeys.admin.cms.comments(postId);
    return useMutation({
        mutationFn: ({ id, is_approved }) => api.updateAdminComment(id, { is_approved }),
        onMutate: async ({ id, is_approved }) => {
            await qc.cancelQueries({ queryKey: key });
            const previous = qc.getQueryData(key);
            qc.setQueryData(key, (old) => {
                const list = toList(old);
                return list.map((c) => (c.id === id ? { ...c, is_approved } : c));
            });
            return { previous };
        },
        onError: (err, _vars, ctx) => {
            qc.setQueryData(key, ctx?.previous);
            toast.error(err?.message || 'Could not update the comment');
        },
        onSuccess: (_d, { is_approved }) => toast.success(is_approved ? 'Comment shown' : 'Comment hidden'),
        onSettled: () => {
            qc.invalidateQueries({ queryKey: key });
            qc.invalidateQueries({ queryKey: queryKeys.admin.cms.blog, exact: true });
        },
    });
}

export function useDeleteComment(postId) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.deleteAdminComment(id),
        onSuccess: () => {
            toast.success('Comment deleted');
            qc.invalidateQueries({ queryKey: queryKeys.admin.cms.comments(postId) });
            qc.invalidateQueries({ queryKey: queryKeys.admin.cms.blog, exact: true });
        },
        onError: (err) => toast.error(err?.message || 'Could not delete the comment'),
    });
}

// ─── Tag management ─────────────────────────────────────────────────────────────

/** Tags change what both lists show, so refresh tags and both lists. */
function invalidateTagged(qc) {
    qc.invalidateQueries({ queryKey: queryKeys.admin.cms.tags });
    qc.invalidateQueries({ queryKey: queryKeys.admin.cms.portfolio });
    qc.invalidateQueries({ queryKey: queryKeys.admin.cms.blog });
}

export function useRenameTag() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, name }) => api.updateAdminTag(id, { name }),
        onSuccess: (tag) => {
            toast.success(`Renamed to "${tag?.name}"`);
            invalidateTagged(qc);
        },
        // Field errors (duplicate name) are shown in the form; only toast other failures.
        onError: (err) => {
            if (!err?.data?.name) toast.error(err?.message || 'Could not rename the tag');
        },
    });
}

export function useMergeTag() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, into }) => api.mergeAdminTag(id, into),
        onSuccess: (tag) => {
            toast.success(`Merged into "${tag?.name}"`);
            invalidateTagged(qc);
        },
        onError: (err) => toast.error(err?.message || 'Could not merge the tags'),
    });
}

export function useDeleteTag() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.deleteAdminTag(id),
        onSuccess: () => {
            toast.success('Tag deleted');
            invalidateTagged(qc);
        },
        onError: (err) => toast.error(err?.message || 'Could not delete the tag'),
    });
}
