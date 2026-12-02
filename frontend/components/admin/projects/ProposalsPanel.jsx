'use client';

import { useState } from 'react';
import { FileCheck2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/components/admin/StatusBadge';
import { EmptyState } from '@/components/admin/PageState';
import ProposalDialog from '@/components/admin/billing/ProposalDialog';
import { formatCents } from '@/lib/schemas/billing';
import CreateProposalDialog from './CreateProposalDialog';
import { PanelSection } from './BillingPanel';

/** The project's proposals, with create, view and send. Data comes with the project detail. */
export default function ProposalsPanel({ project, locked }) {
    const proposals = project.proposals ?? [];
    const [newProposal, setNewProposal] = useState(false);
    const [proposalId, setProposalId] = useState(null);

    return (
        <div className="space-y-6">
            <PanelSection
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
            </PanelSection>

            <CreateProposalDialog project={project} open={newProposal} onOpenChange={setNewProposal} />
            <ProposalDialog proposal={proposals.find((p) => p.id === proposalId) ?? null} onOpenChange={(o) => !o && setProposalId(null)} />
        </div>
    );
}
