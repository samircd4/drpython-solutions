'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Check, Loader2, Pencil, Send, X } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import StatusBadge from '@/components/admin/StatusBadge';
import ProposalMarkdown from '@/components/billing/ProposalMarkdown';
import { useRespondToProposal } from '@/hooks/useDashboardBilling';
import { useSendDraftSellerProposal, useUpdateSellerProposal } from '@/hooks/useSellerProjectBilling';
import { sellerProposalSchema } from '@/lib/schemas/billing';
import { valueToMoney } from '@/lib/utils/formatters';

const FIELDS = ['title', 'body_md', 'amount'];

const editDefaults = (p) => ({
    title: p.title || '',
    body_md: p.body_md || '',
    amount: p.amount_cents ? (Number(p.amount_cents) / 100).toFixed(2) : '',
});

/** Budget shown on a proposal: its own amount, or the project's value when it has none. */
export const proposalBudget = (p) => (p.amount_cents ? Number(p.amount_cents) / 100 : Number(p._projectValue || 0));

/** Seller: edit title, body and budget of a draft or sent proposal. */
function ProposalEditForm({ proposal, onDone }) {
    const update = useUpdateSellerProposal();
    const form = useForm({ resolver: zodResolver(sellerProposalSchema), defaultValues: editDefaults(proposal) });

    const onSubmit = (values) =>
        update.mutate(
            { projectId: proposal._projectId, proposalId: proposal.id, values },
            {
                onSuccess: onDone,
                onError: (err) => {
                    for (const [field, msg] of Object.entries(err?.data ?? {})) {
                        const name = field === 'amount_cents' ? 'amount' : field;
                        if (FIELDS.includes(name)) form.setError(name, { message: Array.isArray(msg) ? msg[0] : String(msg) });
                    }
                },
            },
        );

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
                <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Title</FormLabel>
                            <FormControl>
                                <Input {...field} disabled={update.isPending} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="body_md"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Proposal</FormLabel>
                            <FormControl>
                                <Textarea rows={10} className="min-h-48 resize-y" {...field} disabled={update.isPending} />
                            </FormControl>
                            <FormDescription>Markdown works.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="amount"
                    render={({ field }) => (
                        <FormItem className="sm:max-w-xs">
                            <FormLabel>Budget in USD (optional)</FormLabel>
                            <FormControl>
                                <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="1500" {...field} disabled={update.isPending} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <DialogFooter className="gap-2">
                    <Button type="button" variant="outline" onClick={onDone} disabled={update.isPending}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={update.isPending}>
                        {update.isPending ? <Loader2 className="animate-spin" /> : <Check />}
                        Save changes
                    </Button>
                </DialogFooter>
            </form>
        </Form>
    );
}

/**
 * One proposal. Buyers accept or decline a sent proposal (decline asks first). Sellers edit a
 * draft or sent proposal and send a draft. `proposal` comes from the live billing query.
 */
export default function ProposalDialog({ proposal, isSellerView, onOpenChange }) {
    const respond = useRespondToProposal();
    const sendDraft = useSendDraftSellerProposal();
    const [editing, setEditing] = useState(false);
    const [confirmDecline, setConfirmDecline] = useState(false);

    const busy = respond.isPending;
    const canRespond = !isSellerView && proposal?.status === 'sent';
    const canEdit = isSellerView && (proposal?.status === 'draft' || proposal?.status === 'sent');

    function close(next) {
        if (next) return onOpenChange(true);
        if (busy) return undefined;
        setEditing(false);
        setConfirmDecline(false);
        respond.reset();
        return onOpenChange(false);
    }

    const answer = (action) =>
        respond.mutate(
            { projectId: proposal._projectId, proposalId: proposal.id, action },
            { onSuccess: () => close(false), onSettled: () => setConfirmDecline(false) },
        );

    return (
        <>
            <Dialog open={Boolean(proposal)} onOpenChange={close}>
                <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                    {proposal && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex flex-wrap items-center gap-2 pr-8">
                                    {editing ? 'Edit proposal' : proposal.title || 'Proposal'}
                                    {!editing && <StatusBadge status={proposal.status} />}
                                </DialogTitle>
                                <DialogDescription>
                                    {proposal._projectTitle || 'Project'}
                                    {proposal.sent_at ? ` · sent ${new Date(proposal.sent_at).toLocaleDateString()}` : ''}
                                    {` · budget $${valueToMoney(proposalBudget(proposal))}`}
                                </DialogDescription>
                            </DialogHeader>

                            {editing ? (
                                <ProposalEditForm key={proposal.id} proposal={proposal} onDone={() => setEditing(false)} />
                            ) : (
                                <>
                                    <ScrollArea className="max-h-[50svh] rounded-md border border-border p-4">
                                        <ProposalMarkdown>{proposal.body_md}</ProposalMarkdown>
                                    </ScrollArea>

                                    {respond.error && (
                                        <Alert variant="destructive">
                                            <AlertCircle />
                                            <AlertDescription>
                                                {respond.error?.data?.detail || respond.error.message || 'Your answer was not saved. Try again.'}
                                            </AlertDescription>
                                        </Alert>
                                    )}

                                    {(canRespond || canEdit || (isSellerView && proposal.status === 'draft')) && (
                                        <DialogFooter className="gap-2">
                                            {canRespond && (
                                                <>
                                                    <Button variant="outline" disabled={busy} onClick={() => setConfirmDecline(true)}>
                                                        <X /> Decline
                                                    </Button>
                                                    <Button disabled={busy} onClick={() => answer('accept')}>
                                                        {busy && respond.variables?.action === 'accept' ? <Loader2 className="animate-spin" /> : <Check />}
                                                        Accept proposal
                                                    </Button>
                                                </>
                                            )}
                                            {canEdit && (
                                                <Button variant="outline" onClick={() => setEditing(true)}>
                                                    <Pencil /> Edit
                                                </Button>
                                            )}
                                            {isSellerView && proposal.status === 'draft' && (
                                                <Button
                                                    disabled={sendDraft.isPending}
                                                    onClick={() => sendDraft.mutate({ projectId: proposal._projectId, proposalId: proposal.id })}
                                                >
                                                    {sendDraft.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                                                    Send to client
                                                </Button>
                                            )}
                                        </DialogFooter>
                                    )}
                                </>
                            )}
                        </>
                    )}
                </DialogContent>
            </Dialog>

            <AlertDialog open={confirmDecline} onOpenChange={(next) => !busy && setConfirmDecline(next)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Decline this proposal?</AlertDialogTitle>
                        <AlertDialogDescription>
                            &ldquo;{proposal?.title || 'This proposal'}&rdquo; is marked as declined. To talk it over, message the team from Messages.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel>
                        <AlertDialogAction
                            variant="destructive"
                            disabled={busy}
                            onClick={(e) => {
                                e.preventDefault();
                                answer('reject');
                            }}
                        >
                            {busy ? <Loader2 className="animate-spin" /> : null}
                            Decline proposal
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
