import Link from 'next/link';
import { ArrowRight, FilePlus2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { centsToMoney, valueToMoney } from '@/lib/utils/formatters';

const OPEN_INVOICE = (inv) => !['paid', 'void'].includes(inv.status);

/**
 * Money on this project: paid against the budget, open invoices and proposals. The seller can send a
 * new invoice or proposal from here; buyers get a link to the billing tab to act on them.
 */
export default function BillingCard({ project, viewer, onAddInvoice, onAddProposal }) {
    const invoices = project.invoices ?? [];
    const proposals = project.proposals ?? [];
    const budgetCents = Math.round(Number(project.value || 0) * 100);
    const paidCents = invoices.filter((i) => i.status === 'paid').reduce((sum, i) => sum + Number(i.amount_total_cents || 0), 0);
    const paidPct = budgetCents > 0 ? Math.min(100, Math.round((paidCents / budgetCents) * 100)) : 0;
    const openInvoices = invoices.filter(OPEN_INVOICE);
    const openProposals = proposals.filter((p) => p.status === 'sent');
    const latest = openInvoices[0];
    // Invoices and proposals once the seller has taken the project on (not while it waits for approval).
    const canSend = viewer === 'seller' && ['active', 'on_hold', 'delivered'].includes(project.status);

    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Billing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
                <div className="space-y-1">
                    <div className="flex justify-between tabular-nums">
                        <span className="text-muted-foreground">Paid</span>
                        <span className="text-foreground">
                            ${centsToMoney(paidCents)} <span className="text-muted-foreground">of ${valueToMoney(project.value)}</span>
                        </span>
                    </div>
                    <Progress value={paidPct} className="h-1.5" aria-label={`${paidPct}% paid`} />
                </div>
                <dl className="divide-y divide-border">
                    <div className="flex justify-between py-1.5">
                        <dt className="text-muted-foreground">Open invoices</dt>
                        <dd className="tabular-nums text-foreground">{openInvoices.length}</dd>
                    </div>
                    <div className="flex justify-between py-1.5">
                        <dt className="text-muted-foreground">Proposals awaiting reply</dt>
                        <dd className="tabular-nums text-foreground">{openProposals.length}</dd>
                    </div>
                </dl>
                {latest && (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                        <span className="truncate text-foreground">{latest.number || `Invoice ${latest.id}`}</span>
                        <span className="tabular-nums text-foreground">${centsToMoney(latest.amount_total_cents)}</span>
                    </div>
                )}
                {canSend && (
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" size="sm" onClick={onAddInvoice}>
                            <FilePlus2 />
                            Invoice
                        </Button>
                        <Button variant="outline" size="sm" onClick={onAddProposal}>
                            <Send />
                            Proposal
                        </Button>
                    </div>
                )}
                {viewer === 'client' && (openInvoices.length > 0 || openProposals.length > 0) && (
                    <Button asChild variant="link" size="sm" className="h-auto px-0">
                        <Link href="/dashboard/billing">
                            Open billing
                            <ArrowRight />
                        </Link>
                    </Button>
                )}
                {viewer === 'staff' && (
                    <Button asChild variant="link" size="sm" className="h-auto px-0">
                        <Link href={`/admin/projects/${project.id}`}>
                            Manage billing in admin
                            <ArrowRight />
                        </Link>
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
