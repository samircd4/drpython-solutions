'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

/** The seller's own public-profile fields, with is_visible / hidden_reason. */
export function useSellerProfile() {
    return useQuery({ queryKey: queryKeys.seller.profile, queryFn: () => api.getSellerProfile() });
}

/** PATCH /seller/profile/. The response replaces the cached profile (it carries the new visibility). */
export function useUpdateSellerProfile() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (changes) => api.updateSellerProfile(changes),
        onSuccess: (profile) => qc.setQueryData(queryKeys.seller.profile, profile),
    });
}

/** Leads sent from the seller's public profile, newest first. */
export function useSellerLeads() {
    return useQuery({ queryKey: queryKeys.seller.leads, queryFn: () => api.getSellerLeads(), select: toList });
}
