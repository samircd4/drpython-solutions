'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

export function useAdminReviews() {
    return useQuery({ queryKey: queryKeys.admin.reviews, queryFn: () => api.getAdminReviews(), select: toList });
}

export function useDeleteReview() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.deleteAdminReview(id),
        onSuccess: () => {
            toast.success('Review deleted');
            qc.invalidateQueries({ queryKey: queryKeys.admin.reviews });
        },
        onError: (err) => toast.error(err?.message || 'Could not delete the review'),
    });
}

/** Average of the three 1–5 ratings, or null. */
export function reviewAverage(r) {
    const vals = [r.rating_communication, r.rating_quality, r.rating_timeliness].map(Number).filter((n) => n > 0);
    return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
}
