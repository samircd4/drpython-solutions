'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCreateProposal } from '@/hooks/useAdminProjects';
import { adminProposalSchema } from '@/lib/schemas/admin-project';

const DEFAULTS = { title: '', body_md: '', amount: '' };

/** Draft proposal for a project. Send it from the billing tab or /admin/billing. */
export default function CreateProposalDialog({ project, open, onOpenChange }) {
    const create = useCreateProposal(project.id);
    const form = useForm({ resolver: zodResolver(adminProposalSchema), defaultValues: DEFAULTS });

    const close = (next) => {
        if (create.isPending) return;
        if (!next) form.reset(DEFAULTS);
        onOpenChange(next);
    };

    const onSubmit = (values) =>
        create.mutate(values, {
            onSuccess: () => close(false),
            onError: (err) => {
                for (const [field, msg] of Object.entries(err?.data ?? {})) {
                    const name = field === 'amount_cents' ? 'amount' : field;
                    if (name in DEFAULTS) form.setError(name, { message: Array.isArray(msg) ? msg[0] : String(msg) });
                }
            },
        });

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>New proposal</DialogTitle>
                    <DialogDescription>For {project.title}. Saved as a draft.</DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Title</FormLabel>
                                        <FormControl>
                                            <Input className="h-9" placeholder="Phase 2: monitoring and alerts" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="amount"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Amount (USD)</FormLabel>
                                        <FormControl>
                                            <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="Optional" className="h-9" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="body_md"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Proposal</FormLabel>
                                    <FormControl>
                                        <Textarea rows={10} className="font-mono text-sm" placeholder={'## Scope\n\n- …\n\n## Timeline\n\n…'} {...field} />
                                    </FormControl>
                                    <FormDescription>Markdown. The client sees it rendered.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => close(false)} disabled={create.isPending}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={create.isPending}>
                                {create.isPending && <Loader2 className="animate-spin" />}
                                Save draft
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
