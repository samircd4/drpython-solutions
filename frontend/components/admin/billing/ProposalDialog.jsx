'use client';

import ReactMarkdown from 'react-markdown';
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
import { useSendProposal } from '@/hooks/useAdminBilling';

// Dense dashboard sizes. react-markdown escapes raw HTML, so the body can't inject markup.
const md = {
    h1: (p) => <h3 className="mt-4 mb-2 text-base font-semibold text-foreground first:mt-0" {...p} />,
    h2: (p) => <h3 className="mt-4 mb-2 text-base font-semibold text-foreground first:mt-0" {...p} />,
    h3: (p) => <h4 className="mt-3 mb-1.5 text-sm font-semibold text-foreground" {...p} />,
    p: (p) => <p className="mb-3 text-sm leading-relaxed text-muted-foreground" {...p} />,
    ul: (p) => <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground" {...p} />,
    ol: (p) => <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground" {...p} />,
    a: (p) => <a className="text-primary underline underline-offset-4" target="_blank" rel="noopener noreferrer" {...p} />,
    strong: (p) => <strong className="font-semibold text-foreground" {...p} />,
    code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground" {...p} />,
    hr: () => <hr className="my-4 border-border" />,
};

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
                            {proposal.body_md ? (
                                <ReactMarkdown components={md}>{proposal.body_md}</ReactMarkdown>
                            ) : (
                                <p className="text-sm text-muted-foreground italic">This proposal has no body yet.</p>
                            )}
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
