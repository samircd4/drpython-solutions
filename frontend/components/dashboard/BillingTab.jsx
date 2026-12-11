'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CreditCard, FileSignature, Loader2, Printer, Receipt, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import StatusBadge from '@/components/admin/StatusBadge';
import InvoicePdfDialog from '@/components/billing/InvoicePdfDialog';
import InvoiceDialog from '@/components/dashboard/billing/InvoiceDialog';
import ProposalDialog, { proposalBudget } from '@/components/dashboard/billing/ProposalDialog';
import useDashboard, { useDashboardData } from '@/hooks/useDashboard';
import { usePayInvoice } from '@/hooks/useDashboardBilling';
import { canPayInvoice } from '@/lib/utils/billing-utils';
import { centsToMoney, invoicePaymentLabel, valueToMoney } from '@/lib/utils/formatters';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');
const invoiceMoney = (inv) => `${(inv.currency || 'usd').toUpperCase()} ${centsToMoney(inv.amount_total_cents)}`;
const sameDoc = (a, sel) => sel && String(a._projectId) === String(sel.projectId) && a.id === sel.id;

function CountBadge({ count, label }) {
    if (!count) return null;
    return (
        <Badge className="h-5 min-w-5 rounded-full px-1.5 tabular-nums" aria-label={label}>
            {count}
        </Badge>
    );
}

function BillingSkeleton() {
    return (
        <div className="space-y-2" aria-busy="true">
            <span className="sr-only">Loading billing…</span>
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
        </div>
    );
}

function InvoiceActions({ invoice, isSellerView, onView, onPdf, onPay, paying }) {
    return (
        <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => onView(invoice)}>
                View
            </Button>
            {/* The PDF is client-only (/client/invoices/{id}/pdf/ 404s for the seller). */}
            {!isSellerView && (
                <Button variant="ghost" size="icon-sm" onClick={() => onPdf(invoice)} aria-label={`PDF of invoice ${invoice.number || invoice.id}`} title="PDF">
                    <Printer />
                </Button>
            )}
            {!isSellerView && canPayInvoice(invoice.status) && (
                <Button size="sm" disabled={paying} onClick={() => onPay(invoice)}>
                    {paying ? <Loader2 className="animate-spin" /> : <CreditCard />}
                    Pay now
                </Button>
            )}
        </div>
    );
}

function InvoicesPanel({ invoices, isSellerView, onView, onPdf, onPay, payingId }) {
    if (invoices.length === 0) {
        return (
            <Card>
                <EmptyState
                    icon={Receipt}
                    title="No invoices yet"
                    description={isSellerView
                        ? 'Send an invoice from a project page and it shows up here.'
                        : 'Invoices for your projects appear here once the team sends them.'}
                >
                    <Button asChild variant="outline" size="sm" className="mt-2">
                        <Link href="/dashboard/projects">Go to projects</Link>
                    </Button>
                </EmptyState>
            </Card>
        );
    }

    const status = (inv) => (isSellerView ? inv.status : invoicePaymentLabel(inv.status));

    return (
        <>
            <ul className="space-y-2 md:hidden" aria-label="Invoices">
                {invoices.map((inv) => (
                    <li key={`${inv._projectId}-${inv.id}`}>
                        <Card className="gap-3 px-4 py-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-medium text-foreground">{inv.number || `#${inv.id}`}</p>
                                    <p className="truncate text-sm text-muted-foreground">{inv._projectTitle}</p>
                                </div>
                                <StatusBadge status={status(inv)} />
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-muted-foreground">{formatDate(inv.issued_at || inv.created_at)}</span>
                                <span className="font-medium tabular-nums text-foreground">{invoiceMoney(inv)}</span>
                            </div>
                            <InvoiceActions invoice={inv} isSellerView={isSellerView} onView={onView} onPdf={onPdf} onPay={onPay} paying={payingId === inv.id} />
                        </Card>
                    </li>
                ))}
            </ul>

            <Card className="hidden py-0 md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-4">Invoice</TableHead>
                            <TableHead>Project</TableHead>
                            <TableHead>Issued</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="pr-4 text-right">
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {invoices.map((inv) => (
                            <TableRow key={`${inv._projectId}-${inv.id}`}>
                                <TableCell className="pl-4 font-medium text-foreground">{inv.number || `#${inv.id}`}</TableCell>
                                <TableCell className="max-w-56 truncate text-muted-foreground">{inv._projectTitle}</TableCell>
                                <TableCell className="text-muted-foreground">{formatDate(inv.issued_at || inv.created_at)}</TableCell>
                                <TableCell className="text-right font-medium tabular-nums text-foreground">{invoiceMoney(inv)}</TableCell>
                                <TableCell>
                                    <StatusBadge status={status(inv)} />
                                </TableCell>
                                <TableCell className="pr-4">
                                    <InvoiceActions invoice={inv} isSellerView={isSellerView} onView={onView} onPdf={onPdf} onPay={onPay} paying={payingId === inv.id} />
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Card>
        </>
    );
}

function ProposalsPanel({ proposals, isSellerView, onView }) {
    if (proposals.length === 0) {
        return (
            <Card>
                <EmptyState
                    icon={FileSignature}
                    title="No proposals yet"
                    description={isSellerView
                        ? 'Send a proposal from a project page and it shows up here.'
                        : 'When the team scopes a project, its proposal shows up here for you to accept.'}
                />
            </Card>
        );
    }

    const actionLabel = (p) => (!isSellerView && p.status === 'sent' ? 'Review' : 'View');

    return (
        <>
            <ul className="space-y-2 md:hidden" aria-label="Proposals">
                {proposals.map((p) => (
                    <li key={`${p._projectId}-${p.id}`}>
                        <Card className="gap-3 px-4 py-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-medium text-foreground">{p.title || `#${p.id}`}</p>
                                    <p className="truncate text-sm text-muted-foreground">{p._projectTitle}</p>
                                </div>
                                <StatusBadge status={p.status} />
                            </div>
                            <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="tabular-nums text-foreground">${valueToMoney(proposalBudget(p))}</span>
                                <Button variant={actionLabel(p) === 'Review' ? 'default' : 'outline'} size="sm" onClick={() => onView(p)}>
                                    {actionLabel(p)}
                                </Button>
                            </div>
                        </Card>
                    </li>
                ))}
            </ul>

            <Card className="hidden py-0 md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-4">Proposal</TableHead>
                            <TableHead>Project</TableHead>
                            <TableHead>Sent</TableHead>
                            <TableHead className="text-right">Budget</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="pr-4 text-right">
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {proposals.map((p) => (
                            <TableRow key={`${p._projectId}-${p.id}`}>
                                <TableCell className="max-w-64 truncate pl-4 font-medium text-foreground">{p.title || `#${p.id}`}</TableCell>
                                <TableCell className="max-w-56 truncate text-muted-foreground">{p._projectTitle}</TableCell>
                                <TableCell className="text-muted-foreground">{formatDate(p.sent_at)}</TableCell>
                                <TableCell className="text-right tabular-nums text-foreground">${valueToMoney(proposalBudget(p))}</TableCell>
                                <TableCell>
                                    <StatusBadge status={p.status} />
                                </TableCell>
                                <TableCell className="pr-4 text-right">
                                    <Button variant={actionLabel(p) === 'Review' ? 'default' : 'outline'} size="sm" onClick={() => onView(p)}>
                                        {actionLabel(p)}
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Card>
        </>
    );
}

/**
 * Dashboard → Billing: invoices and proposals across the user's projects, with the dialogs that
 * open them. Buyers pay invoices and answer proposals; sellers see what they sent and act on drafts.
 */
export default function BillingTab() {
    const { activeRole } = useDashboard();
    const isSellerView = activeRole === 'seller';
    const { invoices, proposals, billingLoading, billingError, refetchBilling, pendingInvoiceCount, pendingProposalCount } = useDashboardData();
    const pay = usePayInvoice();

    // Keep only the key of the open document and read it from the live list, so the dialog
    // refreshes after a payment sync, a send or a new line.
    const [view, setView] = useState('invoices');
    const [openInvoice, setOpenInvoice] = useState(null);
    const [pdfInvoice, setPdfInvoice] = useState(null);
    const [openProposal, setOpenProposal] = useState(null);
    const invoice = invoices.find((i) => sameDoc(i, openInvoice)) ?? null;
    const proposal = proposals.find((p) => sameDoc(p, openProposal)) ?? null;

    const keyOf = (doc) => ({ projectId: doc._projectId, id: doc.id });
    const payingId = pay.isPending ? pay.variables?.id : null;

    return (
        <div className="space-y-6">
            <PageHeader
                title={isSellerView ? 'Invoices and proposals' : 'Billing'}
                description={isSellerView
                    ? 'What you have sent to clients on your assigned projects.'
                    : 'Pay invoices and answer proposals for your projects.'}
            />

            {!isSellerView && pendingProposalCount > 0 && (
                <Alert variant="warning">
                    <TriangleAlert />
                    <AlertTitle>
                        {pendingProposalCount === 1 ? 'A proposal is waiting for your answer' : `${pendingProposalCount} proposals are waiting for your answer`}
                    </AlertTitle>
                    <AlertDescription className="gap-3 sm:flex sm:items-center sm:justify-between">
                        <p>
                            {pendingProposalCount === 1
                                ? 'Accept it to get the project started, or decline it.'
                                : 'Accept a proposal to get that project started, or decline it.'}
                        </p>
                        {view !== 'proposals' && (
                            <Button size="sm" variant="outline" className="shrink-0" onClick={() => setView('proposals')}>
                                See proposals
                            </Button>
                        )}
                    </AlertDescription>
                </Alert>
            )}

            <Tabs value={view} onValueChange={setView} className="gap-4">
                <TabsList>
                    <TabsTrigger value="invoices" className="px-3">
                        Invoices
                        {!isSellerView && <CountBadge count={pendingInvoiceCount} label={`${pendingInvoiceCount} unpaid`} />}
                    </TabsTrigger>
                    <TabsTrigger value="proposals" className="px-3">
                        Proposals
                        {!isSellerView && <CountBadge count={pendingProposalCount} label={`${pendingProposalCount} waiting for your answer`} />}
                    </TabsTrigger>
                </TabsList>

                {billingLoading ? (
                    <BillingSkeleton />
                ) : billingError ? (
                    <ErrorState title="Could not load billing" error={billingError} onRetry={refetchBilling} />
                ) : (
                    <>
                        <TabsContent value="invoices">
                            <InvoicesPanel
                                invoices={invoices}
                                isSellerView={isSellerView}
                                onView={(inv) => setOpenInvoice(keyOf(inv))}
                                onPdf={setPdfInvoice}
                                onPay={(inv) => pay.mutate(inv)}
                                payingId={payingId}
                            />
                        </TabsContent>
                        <TabsContent value="proposals">
                            <ProposalsPanel proposals={proposals} isSellerView={isSellerView} onView={(p) => setOpenProposal(keyOf(p))} />
                        </TabsContent>
                    </>
                )}
            </Tabs>

            <InvoiceDialog
                invoice={invoice}
                isSellerView={isSellerView}
                onOpenChange={(open) => !open && setOpenInvoice(null)}
                onPrint={(inv) => {
                    setOpenInvoice(null);
                    setPdfInvoice(inv);
                }}
                onPay={(inv) => pay.mutate(inv)}
                payPending={pay.isPending}
            />
            <InvoicePdfDialog invoice={pdfInvoice} scope="client" onOpenChange={(open) => !open && setPdfInvoice(null)} />
            <ProposalDialog
                proposal={proposal}
                isSellerView={isSellerView}
                onOpenChange={(open) => !open && setOpenProposal(null)}
            />
        </div>
    );
}
