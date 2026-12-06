'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

export function useAdminServices() {
    return useQuery({ queryKey: queryKeys.admin.services, queryFn: () => api.getAdminServices(), select: toList });
}

/** Publish / unpublish, updated optimistically and rolled back on error. */
export function useToggleServicePublished() {
    const qc = useQueryClient();
    const key = queryKeys.admin.services;
    return useMutation({
        mutationFn: ({ id, is_published }) => api.updateAdminService(id, { is_published }),
        onMutate: async ({ id, is_published }) => {
            await qc.cancelQueries({ queryKey: key });
            const previous = qc.getQueryData(key);
            qc.setQueryData(key, (old) => {
                if (!old) return old;
                const patch = (list) => list.map((s) => (s.id === id ? { ...s, is_published } : s));
                return Array.isArray(old) ? patch(old) : { ...old, results: patch(old.results ?? []) };
            });
            return { previous };
        },
        onError: (err, _vars, ctx) => {
            qc.setQueryData(key, ctx?.previous);
            toast.error(err?.message || 'Could not change the status');
        },
        onSuccess: (_d, { is_published }) => toast.success(is_published ? 'Service published' : 'Service moved to draft'),
        onSettled: () => qc.invalidateQueries({ queryKey: key }),
    });
}

/** Approve (and publish) or send back a seller's listing. Refreshes the table and the editor. */
export function useReviewService() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, decision, note }) => api.reviewAdminService(id, { decision, note }),
        onSuccess: (service, { id, decision }) => {
            toast.success(decision === 'approve' ? 'Approved and published' : 'Sent back to the seller');
            qc.setQueryData(queryKeys.admin.service(id), service);
            qc.invalidateQueries({ queryKey: queryKeys.admin.services });
            qc.invalidateQueries({ queryKey: ['public', 'services'] });
        },
    });
}

export function useDeleteService() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.deleteAdminService(id),
        onSuccess: () => {
            toast.success('Service deleted');
            qc.invalidateQueries({ queryKey: queryKeys.admin.services });
        },
        onError: (err) => toast.error(err?.message || 'Could not delete the service'),
    });
}
