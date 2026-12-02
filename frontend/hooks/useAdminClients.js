'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

export function useAdminClients() {
    return useQuery({ queryKey: queryKeys.admin.clients, queryFn: () => api.getAdminClients(), select: toList });
}

/** Projects for one client (GET /admin/projects/?client=CLT-…). */
export function useAdminClientProjects(clientId) {
    const filters = { client: clientId };
    return useQuery({
        queryKey: queryKeys.admin.projects(filters),
        queryFn: () => api.getAdminProjects(filters),
        select: toList,
        enabled: Boolean(clientId),
    });
}
