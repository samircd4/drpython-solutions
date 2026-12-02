'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

/** One service for the editor (GET /admin/services/{id}/). */
export function useAdminService(id) {
    return useQuery({
        queryKey: queryKeys.admin.service(id),
        queryFn: () => api.getAdminServiceDetail(id),
        enabled: Boolean(id),
    });
}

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
