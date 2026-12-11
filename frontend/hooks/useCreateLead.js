'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

/** POST /public/leads/ (contact form). Public; no cache to invalidate. */
export function useCreateLead() {
    return useMutation({ mutationFn: (lead) => api.createLead(lead) });
}

/** POST /client/projects/ — a signed-in client's start-project request (a project waiting for approval). */
export function useCreateProjectRequest() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (body) => api.createClientProjectRequest(body),
        onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.client.projects }),
    });
}
