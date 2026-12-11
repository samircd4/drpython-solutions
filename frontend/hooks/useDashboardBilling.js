'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, API_BASE_URL } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

const EMPTY = [];
const BILLING = ['client', 'billing'];
const errorText = (err, fallback) => err?.data?.detail || err?.message || fallback;

/** Tag each invoice or proposal with the project it belongs to (the dialogs and actions need it). */
const tagged = (items, p) =>
    toList(items).map((item) => ({ ...item, _projectId: p.id, _projectTitle: p.title, _projectValue: p.value }));

async function loadClientBilling(projects) {
    const perProject = await Promise.all(
        projects.map(async (p) => {
            const [invoices, proposals] = await Promise.all([
                api.getClientProjectInvoices(p.id).catch(() => []),
                api.getClientProjectProposals(p.id).catch(() => []),
            ]);
            return { invoices: tagged(invoices, p), proposals: tagged(proposals, p) };
        }),
    );
    return {
        invoices: perProject.flatMap((x) => x.invoices),
        proposals: perProject.flatMap((x) => x.proposals),
    };
}

/**
 * Invoices and proposals across the dashboard's projects (from useDashboardProjects).
 * Buyers load them per project; the seller project detail already embeds them, so sellers make no request.
 */
export function useDashboardBilling(role, projects, { enabled = true } = {}) {
    const isSeller = role === 'seller';
    const projectIds = useMemo(() => projects.map((p) => p.id), [projects]);

    const query = useQuery({
        queryKey: queryKeys.client.billing(projectIds),
        queryFn: () => loadClientBilling(projects),
        enabled: enabled && !isSeller && projects.length > 0,
    });

    const sellerDocs = useMemo(() => {
        if (!isSeller) return null;
        return {
            invoices: projects.flatMap((p) => tagged(p.invoices || [], p)),
            proposals: projects.flatMap((p) => tagged(p.proposals || [], p)),
        };
    }, [isSeller, projects]);

    const docs = sellerDocs ?? query.data;
    return {
        invoices: docs?.invoices ?? EMPTY,
        proposals: docs?.proposals ?? EMPTY,
        isLoading: !isSeller && query.isLoading,
        error: isSeller ? null : query.error,
        refetch: query.refetch,
    };
}

/** Sidebar badges: invoices still to pay and proposals waiting for an answer. */
export function pendingBillingCounts(invoices, proposals) {
    return {
        pendingInvoiceCount: invoices.filter((inv) => inv.status !== 'paid' && inv.status !== 'void').length,
        pendingProposalCount: proposals.filter((p) => p.status === 'sent').length,
    };
}

/** POST respond (accept | reject) on a proposal, then reload the buyer's billing documents. */
export function useRespondToProposal() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ projectId, proposalId, action }) => api.respondToProposal(projectId, proposalId, action),
        onSuccess: (_data, { action }) => {
            toast.success(action === 'accept' ? 'Proposal accepted.' : 'Proposal declined.');
            return qc.invalidateQueries({ queryKey: BILLING });
        },
    });
}

/** Start Stripe Checkout for an invoice and send the browser there. */
export function usePayInvoice() {
    return useMutation({
        mutationFn: async (invoice) => {
            const res = await api.createClientInvoiceCheckout(invoice._projectId, invoice.id);
            if (!res?.url) throw new Error('Failed to start checkout');
            return res.url;
        },
        onSuccess: (url) => {
            window.location.href = url;
        },
        onError: (err) => toast.error(errorText(err, 'Failed to start checkout')),
    });
}

/** Open the printable invoice in a new tab. The print view authenticates with a token query param. */
export function openInvoicePrint(invoice) {
    const token = localStorage.getItem('access_token') || '';
    const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
    window.open(
        `${API_BASE_URL}/client/projects/${invoice._projectId}/invoices/${invoice.id}/print/${tokenParam}`,
        '_blank',
        'noopener,noreferrer',
    );
}

/** Read Stripe's ?checkout=success|cancel&invoice=&session_id= once, then clear it from the URL. */
export function readCheckoutReturn() {
    const qs = new URLSearchParams(window.location.search || '');
    const checkout = qs.get('checkout');
    if (checkout !== 'success' && checkout !== 'cancel') return null;
    window.history.replaceState({}, '', window.location.pathname);
    return {
        kind: checkout,
        invoiceId: qs.get('invoice'),
        sessionId: qs.get('sessionId') || qs.get('session_id'),
    };
}

/**
 * The banner shown after returning from Stripe. On success it asks the server to sync the invoice
 * with Stripe and refetches a few times, because the webhook may land after the redirect.
 */
export function useCheckoutReturn(invoices, refetch) {
    const [notice, setNotice] = useState(null);
    const synced = useRef(new Set());

    useEffect(() => {
        // The query string is an external system read once after mount.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setNotice(readCheckoutReturn());
    }, []);

    const invoiceId = notice?.kind === 'success' && notice.invoiceId ? Number(notice.invoiceId) : null;
    const invoice = invoiceId ? invoices.find((i) => Number(i.id) === invoiceId) : null;
    const isPaid = String(invoice?.status || '').toLowerCase() === 'paid';
    const projectId = invoice?._projectId;

    useEffect(() => {
        if (!invoiceId || !projectId || isPaid) return undefined;
        const key = `${invoiceId}:${notice?.sessionId || ''}`;
        if (synced.current.has(key)) return undefined;
        synced.current.add(key);

        api.syncClientInvoiceStripe(projectId, invoiceId)
            .then(() => refetch())
            .catch((err) => toast.error(errorText(err, 'Failed to sync payment status')));
        const timers = [1500, 3500, 7000].map((ms) => setTimeout(() => refetch(), ms));
        return () => timers.forEach(clearTimeout);
    }, [invoiceId, projectId, isPaid, notice?.sessionId, refetch]);

    return [notice, setNotice];
}
