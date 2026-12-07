'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { itemToPayload, sellerInvoiceToPayload, toCents } from '@/lib/schemas/billing';

// The seller's project page (/dashboard/projects/[id]) still keeps the project in local state, so
// the two "send new" hooks take an onDone callback from it instead of invalidating a query (3e).
// The dashboard billing dialogs read seller documents from queryKeys.seller.projects, so the
// draft actions below invalidate that.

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

/** A seller mutation on an existing proposal or invoice that refreshes the dashboard's seller projects. */
function useSellerDocMutation(mutationFn, success, failure) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn,
        onSuccess: () => {
            toast.success(success);
            return qc.invalidateQueries({ queryKey: queryKeys.seller.projects });
        },
        onError: (err) => toast.error(errorText(err, failure)),
    });
}

/** PATCH /seller/projects/{id}/proposals/{pk}/ with title, body and budget (dollars → cents). */
export function useUpdateSellerProposal() {
    return useSellerDocMutation(
        ({ projectId, proposalId, values }) =>
            api.updateSellerProposal(projectId, proposalId, {
                title: values.title.trim(),
                body_md: values.body_md.trim(),
                ...(values.amount !== '' ? { amount_cents: toCents(values.amount) } : {}),
            }),
        'Proposal updated.',
        'The proposal was not saved.',
    );
}

/** POST /seller/projects/{id}/proposals/{pk}/send/ — a draft goes to the client. */
export function useSendDraftSellerProposal() {
    return useSellerDocMutation(
        ({ projectId, proposalId }) => api.sendExistingSellerProposal(projectId, proposalId),
        'Proposal sent to the client.',
        'The proposal was not sent.',
    );
}

/** POST /seller/projects/{id}/invoices/{pk}/send/ — a draft goes to the client. */
export function useSendDraftSellerInvoice() {
    return useSellerDocMutation(
        ({ projectId, invoiceId }) => api.sendExistingSellerInvoice(projectId, invoiceId),
        'Invoice sent to the client.',
        'The invoice was not sent.',
    );
}

/** POST /seller/projects/{id}/invoices/{pk}/items/ — the server recalculates the invoice total. */
export function useAddSellerInvoiceItem() {
    return useSellerDocMutation(
        ({ projectId, invoiceId, values }) => api.createSellerInvoiceItem(projectId, invoiceId, itemToPayload(values)),
        'Line added.',
        'The line was not added.',
    );
}
