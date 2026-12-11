'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
import { CalendarIcon, CheckCircle2, Hourglass, Loader2, PackageCheck, PartyPopper, XCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { useAcceptDelivery, useApproveProject, useDeclineProject, useUpdateBrief } from '@/hooks/useProjectDetail';
import { deadlineDate } from '@/lib/project-meta';
import { declineSchema } from '@/lib/schemas/project';
import { projectBriefSchema, toIsoDate } from '@/lib/schemas/services';
import { cn } from '@/lib/utils';

/**
 * What the viewer has to do on a project that needs approval or was delivered, at the top of
 * /dashboard/projects/[id]:
 * - client, needs approval: write the brief (after paying for a service), then wait for the seller
 *   (or, for a request without a seller, for Dr Python to assign one);
 * - seller, needs approval: approve the paid order or decline it with a reason;
 * - client, delivered: accept the delivery (→ completed); seller, delivered: waiting for the client.
 * `checkout` is 'success' | 'cancel' | null, from the Stripe return.
 */
export default function ProjectStatusPanel({ project, viewer, checkout }) {
    if (viewer === 'staff') return null;
    if (project.status === 'needs_approval') {
        return viewer === 'seller' ? <SellerApproval project={project} /> : <ClientWaiting project={project} checkout={checkout} />;
    }
    if (project.status === 'delivered') {
        return viewer === 'client' ? <ClientAccept project={project} /> : <SellerWaitingForClient />;
    }
    if (checkout === 'cancel') {
        return (
            <Alert>
                <XCircle />
                <AlertTitle>Payment cancelled</AlertTitle>
                <AlertDescription>Nothing was charged. You can pay the open invoice from Billing.</AlertDescription>
            </Alert>
        );
    }
    return null;
}

function ClientWaiting({ project, checkout }) {
    const paid = Number(project.paid_amount) > 0;
    const hasSeller = Boolean(project.assigned_to);
    const [editing, setEditing] = useState(!project.description);
    let title = 'Waiting for approval';
    if (checkout === 'success') title = paid ? 'Payment received' : 'Confirming your payment…';
    const who = hasSeller ? project.assigned_to_name || 'The seller' : 'Dr Python';
    const next = hasSeller
        ? `${who} reviews your brief and approves the order before work starts.`
        : 'Dr Python reviews your request, assigns a seller and approves it.';

    return (
        <section aria-labelledby="approval-heading" className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4 md:p-5">
            <div className="flex items-start gap-3">
                {checkout === 'success' ? (
                    <PartyPopper className="mt-0.5 size-5 shrink-0 text-brand-ink" aria-hidden="true" />
                ) : (
                    <Hourglass className="mt-0.5 size-5 shrink-0 text-brand-ink" aria-hidden="true" />
                )}
                <div className="min-w-0 space-y-1">
                    <h2 id="approval-heading" className="font-semibold text-foreground" aria-live="polite">
                        {title}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        {project.description ? next : `Tell ${hasSeller ? who : 'us'} what you need. ${next}`}
                    </p>
                </div>
            </div>
            {editing ? (
                <BriefForm project={project} onDone={() => setEditing(false)} canCancel={Boolean(project.description)} />
            ) : (
                <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => setEditing(true)}>
                    Edit the brief
                </Button>
            )}
        </section>
    );
}

function BriefForm({ project, onDone, canCancel }) {
    const save = useUpdateBrief(project.id);
    const form = useForm({
        resolver: zodResolver(projectBriefSchema),
        defaultValues: { description: project.description || '', deadline: deadlineDate(project.deadline) ?? undefined },
    });
    const onSubmit = (values) =>
        save.mutate(
            { description: values.description, deadline: toIsoDate(values.deadline) ?? null },
            { onSuccess: onDone },
        );

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Your requirements</FormLabel>
                            <FormControl>
                                <Textarea
                                    rows={6}
                                    className="bg-background"
                                    placeholder="The site or data source, what you want out of it, and where it should go."
                                    {...field}
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="deadline"
                    render={({ field }) => (
                        <FormItem className="flex flex-col">
                            <FormLabel>Deadline (optional)</FormLabel>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <FormControl>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className={cn('h-10 w-full justify-start gap-2 bg-background font-normal sm:w-64', !field.value && 'text-muted-foreground')}
                                        >
                                            <CalendarIcon className="size-4" aria-hidden="true" />
                                            {field.value ? format(field.value, 'PPP') : 'Pick a date'}
                                        </Button>
                                    </FormControl>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                        mode="single"
                                        selected={field.value ?? undefined}
                                        onSelect={field.onChange}
                                        disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
                                    />
                                </PopoverContent>
                            </Popover>
                            <FormDescription>Leave it empty if the package delivery time works for you.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <div className="flex flex-wrap gap-2">
                    <Button type="submit" className="cursor-pointer" disabled={save.isPending}>
                        {save.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                        Save brief
                    </Button>
                    {canCancel && (
                        <Button type="button" variant="ghost" className="cursor-pointer" onClick={onDone} disabled={save.isPending}>
                            Cancel
                        </Button>
                    )}
                </div>
            </form>
        </Form>
    );
}

function SellerApproval({ project }) {
    const approve = useApproveProject(project.id);
    const [declineOpen, setDeclineOpen] = useState(false);
    const paid = Number(project.paid_amount) || 0;
    return (
        <Alert className="border-primary/30 bg-primary/5">
            <PackageCheck />
            <AlertTitle>New order: approve it to start</AlertTitle>
            <AlertDescription className="gap-3">
                <p>
                    {project.client_name || 'The client'} paid ${paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    {project.service_title ? ` for ${project.service_title}` : ''}.{' '}
                    {project.description ? 'Read the brief below, then approve or decline.' : 'The client hasn’t written the brief yet; you can message them.'}
                </p>
                <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="cursor-pointer" onClick={() => approve.mutate()} disabled={approve.isPending}>
                        {approve.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                        Approve order
                    </Button>
                    <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => setDeclineOpen(true)} disabled={approve.isPending}>
                        Decline
                    </Button>
                </div>
            </AlertDescription>
            <DeclineDialog projectId={project.id} open={declineOpen} onOpenChange={setDeclineOpen} />
        </Alert>
    );
}

function DeclineDialog({ projectId, open, onOpenChange }) {
    const decline = useDeclineProject(projectId);
    const form = useForm({ resolver: zodResolver(declineSchema), defaultValues: { reason: '' } });
    const change = (next) => {
        if (decline.isPending) return;
        if (!next) form.reset();
        onOpenChange(next);
    };
    const onSubmit = ({ reason }) => decline.mutate(reason, { onSuccess: () => change(false) });

    return (
        <Dialog open={open} onOpenChange={change}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Decline this order?</DialogTitle>
                    <DialogDescription>
                        The project is cancelled and the client is told why. Dr Python refunds their payment.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <FormField
                            control={form.control}
                            name="reason"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Reason</FormLabel>
                                    <FormControl>
                                        <Textarea rows={4} placeholder="e.g. I'm fully booked until next month." {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button type="button" variant="outline" className="cursor-pointer" onClick={() => change(false)} disabled={decline.isPending}>
                                Keep order
                            </Button>
                            <Button type="submit" variant="destructive" className="cursor-pointer" disabled={decline.isPending}>
                                {decline.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                                Decline order
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

function ClientAccept({ project }) {
    const accept = useAcceptDelivery(project.id);
    const [open, setOpen] = useState(false);
    return (
        <Alert className="border-emerald-500/30 bg-emerald-500/5">
            <PackageCheck />
            <AlertTitle>Delivered: please review the work</AlertTitle>
            <AlertDescription className="gap-3">
                <p>
                    {project.assigned_to_name || 'The seller'} has delivered this project. Check the files and milestones, then accept
                    it to complete the project. Something missing? Message the seller first.
                </p>
                <Button size="sm" className="w-fit cursor-pointer" onClick={() => setOpen(true)}>
                    <CheckCircle2 aria-hidden="true" />
                    Accept delivery
                </Button>
            </AlertDescription>
            <ConfirmDialog
                open={open}
                onOpenChange={setOpen}
                title="Accept the delivery?"
                description="The project is marked complete and you can leave a review."
                confirmLabel="Accept delivery"
                cancelLabel="Not yet"
                destructive={false}
                pending={accept.isPending}
                onConfirm={() => accept.mutate(undefined, { onSuccess: () => setOpen(false) })}
            />
        </Alert>
    );
}

function SellerWaitingForClient() {
    return (
        <Alert>
            <Hourglass />
            <AlertTitle>Delivered: waiting for the client</AlertTitle>
            <AlertDescription>The client reviews the work and accepts it to complete the project.</AlertDescription>
        </Alert>
    );
}
