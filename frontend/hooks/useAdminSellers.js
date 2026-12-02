'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

/** Every seller profile (GET /admin/sellers/), for pickers such as "Replace seller". */
export function useAdminSellers({ enabled = true } = {}) {
    return useQuery({ queryKey: queryKeys.admin.sellers, queryFn: () => api.getAdminSellers(), select: toList, enabled });
}
