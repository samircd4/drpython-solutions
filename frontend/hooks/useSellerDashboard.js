'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

/** Earnings (dollars, from paid / sent invoices) and counts for the signed-in seller. */
export function useSellerStats() {
    return useQuery({ queryKey: queryKeys.seller.stats, queryFn: () => api.getSellerStats() });
}

/** The seller's own marketplace listings, with their review status. */
export function useSellerServices() {
    return useQuery({ queryKey: queryKeys.seller.services, queryFn: () => api.getSellerServices(), select: toList });
}

export function useDeleteSellerService() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.deleteSellerService(id),
        onSuccess: () => {
            toast.success('Service deleted');
            qc.invalidateQueries({ queryKey: queryKeys.seller.services });
            qc.invalidateQueries({ queryKey: queryKeys.seller.stats });
        },
        onError: (err) => toast.error(err?.message || 'Could not delete the service'),
    });
}
