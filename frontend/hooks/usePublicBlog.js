'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const toList = (data) => (Array.isArray(data) ? data : data?.results ?? []);

/** Published posts, newest first as the API returns them. */
export function usePublicBlogPosts(filters = {}) {
    return useQuery({
        queryKey: queryKeys.public.blog(filters),
        queryFn: () => api.getBlogPosts(filters),
        select: toList,
    });
}

/**
 * One post. Each GET of the detail endpoint counts a view, so the server page fetches
 * it once and passes `initialData`; with it the client never refetches.
 */
export function usePublicBlogPost(slug, initialData) {
    return useQuery({
        queryKey: queryKeys.public.blogPost(slug),
        queryFn: () => api.getBlogPostDetail(slug),
        enabled: Boolean(slug),
        initialData: initialData ?? undefined,
        staleTime: initialData ? Infinity : 0,
        retry: (count, err) => err?.status !== 404 && count < 1,
    });
}

export function useBlogComments(slug) {
    return useQuery({
        queryKey: queryKeys.public.blogComments(slug),
        queryFn: () => api.getBlogComments(slug),
        enabled: Boolean(slug),
        select: toList,
    });
}

/** Post a comment or a reply (`parent`); refreshes the thread. */
export function useCreateBlogComment(slug) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (body) => api.createBlogComment(slug, body),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.public.blogComments(slug) }),
    });
}

// ─── Likes and bookmarks (localStorage, likes also synced to the API) ─────────

const LIKED_KEY = 'drpython_liked_posts';
const SAVED_KEY = 'drpython_bookmarked_posts';
const EVENT = 'blogReactionsChanged';

function read(key) {
    try {
        return window.localStorage.getItem(key) || '[]';
    } catch {
        return '[]';
    }
}
function write(key, ids) {
    try {
        window.localStorage.setItem(key, JSON.stringify(ids));
    } catch {
        /* storage blocked: the toggle still works for this page view */
    }
    window.dispatchEvent(new Event(EVENT));
}
function subscribe(cb) {
    window.addEventListener(EVENT, cb);
    window.addEventListener('storage', cb);
    return () => {
        window.removeEventListener(EVENT, cb);
        window.removeEventListener('storage', cb);
    };
}
const parse = (raw) => {
    try {
        const v = JSON.parse(raw);
        return Array.isArray(v) ? v.map(String) : [];
    } catch {
        return [];
    }
};

function useStoredIds(key) {
    const raw = useSyncExternalStore(subscribe, () => read(key), () => '[]');
    return useMemo(() => parse(raw), [raw]);
}

/** Like state for one post. `count` starts from the server and moves with the toggle. */
export function usePostReactions(post) {
    const id = post ? String(post.id ?? post.slug) : '';
    const liked = useStoredIds(LIKED_KEY);
    const saved = useStoredIds(SAVED_KEY);
    const isLiked = Boolean(id) && liked.includes(id);
    const isSaved = Boolean(id) && saved.includes(id);
    // Likes changed on this page view; added to the server count.
    const [delta, setDelta] = useState(0);

    const like = useMutation({
        mutationFn: (action) => api.likeBlogPost(id, action),
    });

    const toggleLike = useCallback(() => {
        if (!id) return;
        const next = !isLiked;
        write(LIKED_KEY, next ? [...liked, id] : liked.filter((x) => x !== id));
        setDelta((d) => d + (next ? 1 : -1));
        like.mutate(next ? 'like' : 'unlike');
    }, [id, isLiked, liked, like]);

    const toggleSave = useCallback(() => {
        if (!id) return;
        write(SAVED_KEY, isSaved ? saved.filter((x) => x !== id) : [...saved, id]);
    }, [id, isSaved, saved]);

    // The server count already includes this browser's earlier like; only adjust for changes made here.
    const likesCount = Math.max(0, Number(post?.likes_count ?? 0) + delta);

    return { isLiked, isSaved, toggleLike, toggleSave, likesCount };
}
