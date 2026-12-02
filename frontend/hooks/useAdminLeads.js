'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

// Lead.STATUS_CHOICES (backend/apps/leads/models.py). "Converted" is only set by convert.
export const LEAD_STATUSES = ['New', 'Reviewed', 'Contacted', 'Quote Sent', 'Converted', 'Declined'];

export function useAdminLeads() {
    return useQuery({ queryKey: queryKeys.admin.leads, queryFn: () => api.getAdminLeads(), select: toList });
}

export function useUpdateLeadStatus() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, status }) => api.updateLeadStatus(id, status),
        onSuccess: (_data, { status }) => {
            toast.success(`Lead marked ${status}`);
            qc.invalidateQueries({ queryKey: queryKeys.admin.leads });
        },
        onError: (err) => toast.error(err?.message || 'Could not update the lead'),
    });
}

/** POST /admin/leads/{id}/convert/ creates a project (and a client if needed). */
export function useConvertLead() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.convertLead(id),
        onSuccess: () => {
            toast.success('Lead converted to a project');
            qc.invalidateQueries({ queryKey: queryKeys.admin.leads });
            qc.invalidateQueries({ queryKey: ['admin', 'projects'] });
            qc.invalidateQueries({ queryKey: queryKeys.admin.clients });
            qc.invalidateQueries({ queryKey: queryKeys.admin.stats });
        },
        onError: (err) => toast.error(err?.message || 'Could not convert the lead'),
    });
}
