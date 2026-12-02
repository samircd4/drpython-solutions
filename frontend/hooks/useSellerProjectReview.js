'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

/** { client_reviewed, review } for the seller's review of the client on a project. */
export function useSellerProjectReview(projectId, { enabled = true } = {}) {
    return useQuery({
        queryKey: queryKeys.seller.projectReview(projectId),
        queryFn: () => api.getSellerProjectReview(projectId),
        enabled: Boolean(projectId) && enabled,
    });
}

export function useSubmitSellerReview(projectId) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data) => api.submitSellerProjectReview(projectId, data),
        onSuccess: () => {
            toast.success('Review sent');
            qc.invalidateQueries({ queryKey: queryKeys.seller.projectReview(projectId) });
        },
        onError: (err) => toast.error(err?.data?.detail || err?.message || 'Could not send the review'),
    });
}
