'use client';

import { useState } from 'react';
import Link from 'next/link';
import { FileCheck2, FileText, Plus } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/components/admin/StatusBadge';
import { EmptyState } from '@/components/admin/PageState';
import CreateInvoiceDialog from '@/components/admin/billing/CreateInvoiceDialog';
import InvoiceSheet from '@/components/admin/billing/InvoiceSheet';
import ProposalDialog from '@/components/admin/billing/ProposalDialog';
import { formatCents } from '@/lib/schemas/billing';
import CreateProposalDialog from './CreateProposalDialog';

// Same print route and ?token= auth as /admin/billing (known follow-up: blob download).
function printInvoice(inv) {
    const t = window.localStorage.getItem('access_token') || '';
    const q = t ? `?token=${encodeURIComponent(t)}` : '';
    window.open(`${API_BASE_URL}/admin/projects/${inv.project}/invoices/${inv.id}/print/${q}`, '_blank', 'noopener,noreferrer');
}

function Section({ title, count, action, children }) {
    return (
        <section className="space-y-2">
            <div className="flex items-center gap-2">
                <h3 className="text-sm font-medium text-foreground">{title}</h3>
                <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{count}</span>
                <div className="ml-auto">{action}</div>
            </div>
            {children}
        </section>
    );
}

/** The project's invoices and proposals, with create, view and send. Data comes with the project detail. */
export default function BillingPanel({ project, locked }) {
    const invoices = project.invoices ?? [];
    const proposals = project.proposals ?? [];
    const [newInvoice, setNewInvoice] = useState(false);
    const [newProposal, setNewProposal] = useState(false);
    const [invoiceId, setInvoiceId] = useState(null);
    const [proposalId, setProposalId] = useState(null);
    const paid = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + (i.amount_total_cents || 0), 0);
    const open = invoices.filter((i) => ['draft', 'sent'].includes(i.status)).reduce((s, i) => s + (i.amount_total_cents || 0), 0);

    return (
        <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                    ['Paid', formatCents(paid)],
                    ['Outstanding', formatCents(open)],
                    ['Contract value', formatCents(Number(project.value || 0) * 100)],
                ].map(([label, value]) => (
                    <div key={label} className="rounded-md border border-border px-3 py-2">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="text-base font-semibold tabular-nums text-foreground">{value}</dd>
                    </div>
                ))}
            </dl>

            <Section
                title="Invoices"
                count={invoices.length}
                action={
                    !locked && (
                        <Button size="sm" variant="outline" onClick={() => setNewInvoice(true)}>
                            <Plus />
                            New invoice
                        </Button>
                    )
                }
            >
                {invoices.length === 0 ? (
                    <EmptyState icon={FileText} title="No invoices for this project" className="rounded-md border border-dashed border-border py-6" />
                ) : (
                    <ul className="divide-y divide-border rounded-md border border-border">
                        {invoices.map((inv) => (
                            <li key={inv.id}>
                                <button
                                    type="button"
                                    onClick={() => setInvoiceId(inv.id)}
                                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors duration-150 hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none"
                                >
                                    <span className="font-mono text-foreground">{inv.number || `INV-${inv.id}`}</span>
                                    <StatusBadge status={inv.status} />
                                    <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">
                                        {inv.due_date ? `Due ${inv.due_date}` : 'No due date'}
                                    </span>
                                    <span className="w-24 text-right tabular-nums text-foreground">{formatCents(inv.amount_total_cents)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            <Section
                title="Proposals"
                count={proposals.length}
                action={
                    !locked && (
                        <Button size="sm" variant="outline" onClick={() => setNewProposal(true)}>
                            <Plus />
                            New proposal
                        </Button>
                    )
                }
            >
                {proposals.length === 0 ? (
                    <EmptyState icon={FileCheck2} title="No proposals for this project" className="rounded-md border border-dashed border-border py-6" />
                ) : (
                    <ul className="divide-y divide-border rounded-md border border-border">
                        {proposals.map((p) => (
                            <li key={p.id}>
                                <button
                                    type="button"
                                    onClick={() => setProposalId(p.id)}
                                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors duration-150 hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none"
                                >
                                    <span className="min-w-0 flex-1 truncate text-foreground">{p.title || `Proposal ${p.id}`}</span>
                                    <StatusBadge status={p.status} />
                                    <span className="w-24 text-right tabular-nums text-muted-foreground">
                                        {p.amount_cents ? formatCents(p.amount_cents) : '—'}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            <p className="text-xs text-muted-foreground">
                All invoices and payments are also in{' '}
                <Link href="/admin/billing" className="text-primary underline-offset-4 hover:underline">
                    Billing
                </Link>
                .
            </p>

            <CreateInvoiceDialog open={newInvoice} onOpenChange={setNewInvoice} project={project} />
            <CreateProposalDialog project={project} open={newProposal} onOpenChange={setNewProposal} />
            <InvoiceSheet
                invoice={invoices.find((i) => i.id === invoiceId) ?? null}
                onOpenChange={(o) => !o && setInvoiceId(null)}
                onPrint={printInvoice}
            />
            <ProposalDialog proposal={proposals.find((p) => p.id === proposalId) ?? null} onOpenChange={(o) => !o && setProposalId(null)} />
        </div>
    );
}
