'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const toList = (data) => (Array.isArray(data) ? data : data?.results ?? []);

/** /sellers directory. Keeps the old cards on screen while a new filter loads. */
export function usePublicSellers(filters = {}) {
    return useQuery({
        queryKey: queryKeys.public.sellers(filters),
        queryFn: () => api.getPublicSellers(filters),
        select: toList,
        placeholderData: keepPreviousData,
    });
}

/** Skills and levels in use, for the directory filters. */
export function usePublicSellerFacets() {
    return useQuery({
        queryKey: queryKeys.public.sellerFacets,
        queryFn: () => api.getPublicSellerFacets(),
        staleTime: 5 * 60_000,
    });
}

/** One public profile. The server page passes `initialData`; a 404 is final. */
export function usePublicSeller(slug, initialData) {
    return useQuery({
        queryKey: queryKeys.public.seller(slug),
        queryFn: () => api.getPublicSeller(slug),
        enabled: Boolean(slug),
        initialData: initialData ?? undefined,
        staleTime: initialData ? 60_000 : 0,
        retry: (count, err) => err?.status !== 404 && count < 1,
    });
}

/** One page of client reviews of the seller's work. */
export function usePublicSellerReviews(slug, page = 1, { enabled = true } = {}) {
    return useQuery({
        queryKey: queryKeys.public.sellerReviews(slug, page),
        queryFn: () => api.getPublicSellerReviews(slug, { page }),
        enabled: Boolean(slug) && enabled,
        placeholderData: keepPreviousData,
    });
}

/** POST /public/sellers/<slug>/contact/. Public; nothing to invalidate. */
export function useContactSeller(slug) {
    return useMutation({ mutationFn: (body) => api.contactSeller(slug, body) });
}
