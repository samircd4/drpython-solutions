'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { sellerInvoiceToPayload } from '@/lib/schemas/billing';

// The seller's project page (/dashboard/projects/[id]) still keeps the project in local state, so
// these take an onDone callback to refresh it instead of invalidating a query.

const errorText = (err, fallback) => err?.data?.detail || err?.message || fallback;

/** POST /seller/projects/{id}/proposals/ — one proposal per project; sending again replaces it. */
export function useSendSellerProposal(projectId) {
    return useMutation({
        mutationFn: ({ title, body_md, amount }) =>
            api.sendSellerProposal(projectId, { title: title.trim(), body_md: body_md.trim(), amount: amount || undefined }),
        onSuccess: () => toast.success('Proposal sent to the client.'),
        onError: (err) => toast.error(errorText(err, 'The proposal was not sent.')),
    });
}

/** POST /seller/projects/{id}/invoices/ — creates the invoice already sent to the client. */
export function useSendSellerInvoice(projectId) {
    return useMutation({
        mutationFn: (values) => api.sendSellerInvoice(projectId, sellerInvoiceToPayload(values)),
        onSuccess: (inv) => toast.success(inv?.number ? `Invoice ${inv.number} sent to the client.` : 'Invoice sent to the client.'),
        onError: (err) => toast.error(errorText(err, 'The invoice was not sent.')),
    });
}
