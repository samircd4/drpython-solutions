'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

/** GET /admin/stats/: totals, MRR, 6-month revenue and acquisition series, project status, map data. */
export function useAdminStats() {
    return useQuery({ queryKey: queryKeys.admin.stats, queryFn: () => api.getAdminStats() });
}

/** Rough kind of an activity line, for its icon. The API only returns free text. */
export function activityKind(text = '') {
    const t = text.toLowerCase();
    if (t.includes('created') || t.includes('new')) return 'new';
    if (t.includes('pending') || t.includes('quote')) return 'pending';
    return 'done';
}

/** GET /admin/activity/: newest activity log entries. */
export function useAdminActivity({ limit = 20 } = {}) {
    return useQuery({
        queryKey: queryKeys.admin.activity,
        queryFn: () => api.getAdminActivity(),
        select: (data) =>
            toList(data)
                .slice(0, limit)
                .map((item) => ({
                    id: item.id,
                    text: item.action_text,
                    timestamp: item.timestamp,
                    kind: activityKind(item.action_text),
                })),
    });
}
