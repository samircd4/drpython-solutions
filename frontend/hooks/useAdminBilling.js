'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';
import { invoiceToPayload, itemToPayload } from '@/lib/schemas/billing';

const keys = queryKeys.admin.billing;

export function useBillingStats() {
    return useQuery({ queryKey: keys.stats, queryFn: () => api.getAdminBillingStatsGlobal() });
}
export function useAdminInvoices() {
    return useQuery({ queryKey: keys.invoices, queryFn: () => api.getAdminInvoicesGlobal(), select: toList });
}
export function useAdminProposals() {
    return useQuery({ queryKey: keys.proposals, queryFn: () => api.getAdminProposalsGlobal(), select: toList });
}
export function useAdminPayments() {
    return useQuery({ queryKey: keys.payments, queryFn: () => api.getAdminPaymentsGlobal(), select: toList });
}
/** Projects for the "new invoice" picker. */
export function useAdminProjectOptions({ enabled = true } = {}) {
    return useQuery({
        queryKey: queryKeys.admin.projects({}),
        queryFn: () => api.getAdminProjects(),
        select: toList,
        enabled,
    });
}

/** After any billing change: billing lists + stats, project details (their billing tab), the dashboard. */
function useInvalidateBilling() {
    const qc = useQueryClient();
    return () => {
        qc.invalidateQueries({ queryKey: keys.all });
        qc.invalidateQueries({ queryKey: ['admin', 'project'] });
        qc.invalidateQueries({ queryKey: queryKeys.admin.stats });
    };
}

function errorToast(fallback) {
    return (err) => toast.error(err?.message || fallback);
}

const INVOICE_ACTIONS = {
    send: { call: (id) => api.sendAdminInvoiceGlobal(id), done: 'Invoice sent', fail: 'Could not send the invoice' },
    markPaid: { call: (id) => api.markAdminInvoicePaidGlobal(id), done: 'Invoice marked paid', fail: 'Could not mark it paid' },
    markUnpaid: {
        call: (id) => api.markAdminInvoiceUnpaidGlobal(id),
        done: 'Invoice marked unpaid',
        fail: 'Could not mark it unpaid',
    },
};

/** send | markPaid | markUnpaid on one invoice: `mutate({ action, id })`. */
export function useInvoiceAction() {
    const invalidate = useInvalidateBilling();
    return useMutation({
        mutationFn: ({ action, id }) => INVOICE_ACTIONS[action].call(id),
        onSuccess: (_d, { action }) => {
            toast.success(INVOICE_ACTIONS[action].done);
            invalidate();
        },
        onError: (err, { action }) => toast.error(err?.message || INVOICE_ACTIONS[action].fail),
    });
}

/** Uses the project-scoped DELETE the page has always used. */
export function useDeleteInvoice() {
    const invalidate = useInvalidateBilling();
    return useMutation({
        mutationFn: (invoice) => api.deleteAdminInvoice(invoice.project, invoice.id),
        onSuccess: () => {
            toast.success('Invoice deleted');
            invalidate();
        },
        onError: errorToast('Could not delete the invoice'),
    });
}

/**
 * Create the invoice, then post each line item. If an item fails, the invoice
 * already exists as a draft: the error says so and the lists refresh to show it.
 */
export function useCreateInvoice() {
    const invalidate = useInvalidateBilling();
    return useMutation({
        mutationFn: async (values) => {
            const invoice = await api.createAdminInvoiceGlobal(invoiceToPayload(values));
            try {
                for (const item of values.items) {
                    await api.createAdminInvoiceItemGlobal(invoice.id, itemToPayload(item));
                }
            } catch (err) {
                err.partialInvoice = invoice;
                throw err;
            }
            return invoice;
        },
        onSuccess: (invoice) => toast.success(`Invoice ${invoice.number || invoice.id} created as a draft`),
        onError: (err) =>
            toast.error(
                err?.partialInvoice
                    ? `Invoice ${err.partialInvoice.number || err.partialInvoice.id} was created, but a line item failed: ${err.message}`
                    : err?.message || 'Could not create the invoice',
            ),
        onSettled: invalidate,
    });
}

export function useAddInvoiceItem() {
    const invalidate = useInvalidateBilling();
    return useMutation({
        mutationFn: ({ invoiceId, item }) => api.createAdminInvoiceItemGlobal(invoiceId, itemToPayload(item)),
        onSuccess: () => {
            toast.success('Line item added');
            invalidate();
        },
        onError: errorToast('Could not add the line item'),
    });
}

export function useDeleteInvoiceItem() {
    const invalidate = useInvalidateBilling();
    return useMutation({
        mutationFn: ({ invoiceId, itemId }) => api.deleteAdminInvoiceItemGlobal(invoiceId, itemId),
        onSuccess: () => {
            toast.success('Line item removed');
            invalidate();
        },
        onError: errorToast('Could not remove the line item'),
    });
}

export function useSendProposal() {
    const invalidate = useInvalidateBilling();
    return useMutation({
        mutationFn: (id) => api.sendAdminProposal(id),
        onSuccess: () => {
            toast.success('Proposal sent');
            invalidate();
        },
        onError: errorToast('Could not send the proposal'),
    });
}
