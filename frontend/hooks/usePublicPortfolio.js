'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

/** Public portfolio items. Normalises paginated ({ results }) and plain-array responses. */
export function usePublicPortfolio(filters = {}) {
    return useQuery({
        queryKey: queryKeys.public.portfolio(filters),
        queryFn: () => api.getPortfolioItems(filters),
        select: (data) => (Array.isArray(data) ? data : data?.results ?? []),
    });
}
