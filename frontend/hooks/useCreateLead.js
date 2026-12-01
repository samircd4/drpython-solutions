'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** POST /public/leads/ (contact form). Public; no cache to invalidate. */
export function useCreateLead() {
    return useMutation({ mutationFn: (lead) => api.createLead(lead) });
}
