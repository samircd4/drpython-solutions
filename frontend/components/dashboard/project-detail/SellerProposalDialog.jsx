'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useSendSellerProposal } from '@/hooks/useSellerProjectBilling';
import { sellerProposalSchema } from '@/lib/schemas/billing';

const FIELDS = ['title', 'body_md', 'amount'];

const defaultsFor = (project) => {
    const name = project?.client_profile?.contact_name || project?.client_name || 'there';
    return {
        title: 'Project proposal',
        body_md: `Hi ${name},\n\nThanks for the project. Here is my proposal:\n\n- Scope:\n- Timeline:\n- Revisions:\n\nBest regards`,
        amount: '',
    };
};

/** Seller: write and send the project's proposal to the client. The project page refreshes itself (useSendSellerProposal). */
export default function SellerProposalDialog({ open, onOpenChange, project, onSent }) {
    const send = useSendSellerProposal(project?.id);
    const form = useForm({ resolver: zodResolver(sellerProposalSchema), defaultValues: defaultsFor(project) });

    function close(next) {
        if (send.isPending) return;
        if (!next) form.reset(defaultsFor(project));
        onOpenChange(next);
    }

    const onSubmit = (values) =>
        send.mutate(values, {
            onSuccess: (proposal) => {
                onSent?.(proposal);
                close(false);
            },
            onError: (err) => {
                for (const [field, msg] of Object.entries(err?.data ?? {})) {
                    if (FIELDS.includes(field)) form.setError(field, { message: Array.isArray(msg) ? msg[0] : String(msg) });
                }
            },
        });

    const clientName = project?.client_name || project?.client_profile?.contact_name;

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Send proposal</DialogTitle>
                    <DialogDescription>
                        {clientName ? `${clientName} sees it on their dashboard. ` : 'The client sees it on their dashboard. '}
                        Sending again replaces the earlier proposal.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl>
                                        <Input {...field} disabled={send.isPending} />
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
                                        <Textarea rows={10} className="min-h-48 resize-y" {...field} disabled={send.isPending} />
                                    </FormControl>
                                    <FormDescription>Scope, timeline, milestones and revision policy. Markdown works.</FormDescription>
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
                                        <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="1500" {...field} disabled={send.isPending} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => close(false)} disabled={send.isPending}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={send.isPending}>
                                {send.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                                Send proposal
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
