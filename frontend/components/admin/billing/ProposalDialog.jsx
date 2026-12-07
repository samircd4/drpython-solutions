'use client';

import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import StatusBadge from '@/components/admin/StatusBadge';
import ProposalMarkdown from '@/components/billing/ProposalMarkdown';
import { useSendProposal } from '@/hooks/useAdminBilling';

/** Proposal preview (rendered Markdown) with Send for drafts. */
export default function ProposalDialog({ proposal, onOpenChange }) {
    const send = useSendProposal();
    return (
        <Dialog open={Boolean(proposal)} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                {proposal && (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 pr-8">
                                {proposal.title || 'Proposal'}
                                <StatusBadge status={proposal.status} />
                            </DialogTitle>
                            <DialogDescription>
                                {proposal.project_title || 'No project'} · {proposal.client_name || 'No client'}
                            </DialogDescription>
                        </DialogHeader>
                        <ScrollArea className="max-h-[55svh] rounded-md border border-border p-4">
                            <ProposalMarkdown>{proposal.body_md}</ProposalMarkdown>
                        </ScrollArea>
                        {proposal.status === 'draft' && (
                            <DialogFooter>
                                <Button disabled={send.isPending} onClick={() => send.mutate(proposal.id)}>
                                    {send.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                                    Send to client
                                </Button>
                            </DialogFooter>
                        )}
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
