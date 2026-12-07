'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

/** Every seller profile (GET /admin/sellers/), for the Sellers page and pickers such as "Replace seller". */
export function useAdminSellers({ enabled = true } = {}) {
    return useQuery({ queryKey: queryKeys.admin.sellers, queryFn: () => api.getAdminSellers(), select: toList, enabled });
}

/** PATCH /admin/sellers/<id>/ — profile fields, level, status, hourly rate, force-hide. */
export function useUpdateAdminSeller() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, changes }) => api.updateAdminSeller(id, changes),
        onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.admin.sellers }),
    });
}
