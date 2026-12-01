'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

// Shared by the home hero rating and the reviews carousel so both use one request.
export const HOME_REVIEW_FILTERS = { limit: 100 };

/** Public client reviews (project + service reviews). Returns a plain array. */
export function usePublicReviews(filters = {}, { enabled = true } = {}) {
    return useQuery({
        queryKey: queryKeys.public.reviews(filters),
        queryFn: () => api.getPublicReviews(filters),
        select: (data) => (Array.isArray(data) ? data : data?.results ?? []),
        enabled,
    });
}

/** Average 1–5 rating over reviews that have one, rounded to 1 decimal. */
export function averageRating(reviews) {
    const rated = reviews.map((r) => Number(r.rating)).filter((n) => n > 0 && n <= 5);
    if (!rated.length) return null;
    return Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10;
}
