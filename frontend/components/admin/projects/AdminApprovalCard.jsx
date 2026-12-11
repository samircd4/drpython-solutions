'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Hourglass, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import ReplaceSellerDialog from '@/components/admin/projects/ReplaceSellerDialog';
import { declineSchema } from '@/lib/schemas/project';
import { useApproveAdminProject, useDeclineAdminProject } from '@/hooks/useAdminProjects';

/**
 * A project that needs approval, on /admin/projects/[id]. A paid service order waits for its seller,
 * but staff can approve or decline it for them; a client's request has no seller, so approving it
 * means picking one.
 */
export default function AdminApprovalCard({ project }) {
    const approve = useApproveAdminProject(project.id);
    const [picking, setPicking] = useState(false);
    const [declining, setDeclining] = useState(false);
    const hasSeller = project.assigned_to != null;
    const paid = Number(project.paid_amount) || 0;

    return (
        <Alert className="border-yellow-500/30 bg-yellow-500/5">
            <Hourglass />
            <AlertTitle>Needs approval</AlertTitle>
            <AlertDescription className="gap-3">
                <p>
                    {hasSeller
                        ? `A paid service order waiting for ${project.assigned_to_name || 'its seller'} to approve it. You can answer for them.`
                        : 'A client’s project request. Assign a seller to approve it, or decline it.'}
                    {paid > 0 && ` Paid so far: $${paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}; declining it means refunding that in Stripe.`}
                </p>
                <div className="flex flex-wrap gap-2">
                    {hasSeller ? (
                        <Button size="sm" className="cursor-pointer" onClick={() => approve.mutate(undefined)} disabled={approve.isPending}>
                            {approve.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                            Approve
                        </Button>
                    ) : null}
                    <Button size="sm" variant={hasSeller ? 'outline' : 'default'} className="cursor-pointer" onClick={() => setPicking(true)}>
                        {hasSeller ? 'Approve with another seller' : 'Assign a seller and approve'}
                    </Button>
                    <Button size="sm" variant="ghost" className="cursor-pointer text-destructive hover:text-destructive dark:text-red-400" onClick={() => setDeclining(true)}>
                        Decline
                    </Button>
                </div>
            </AlertDescription>
            <ReplaceSellerDialog project={project} open={picking} onOpenChange={setPicking} approve />
            <AdminDeclineDialog projectId={project.id} open={declining} onOpenChange={setDeclining} paid={paid} />
        </Alert>
    );
}

function AdminDeclineDialog({ projectId, open, onOpenChange, paid }) {
    const decline = useDeclineAdminProject(projectId);
    const form = useForm({ resolver: zodResolver(declineSchema), defaultValues: { reason: '' } });
    const change = (next) => {
        if (decline.isPending) return;
        if (!next) form.reset();
        onOpenChange(next);
    };
    return (
        <Dialog open={open} onOpenChange={change}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Decline this project?</DialogTitle>
                    <DialogDescription>
                        It is cancelled and the client is told why.
                        {paid > 0 ? ' Refund their payment in Stripe afterwards.' : ''}
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form
                        onSubmit={form.handleSubmit(({ reason }) => decline.mutate(reason, { onSuccess: () => change(false) }))}
                        className="space-y-4"
                        noValidate
                    >
                        <FormField
                            control={form.control}
                            name="reason"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Reason (shown to the client)</FormLabel>
                                    <FormControl>
                                        <Textarea rows={4} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button type="button" variant="outline" className="cursor-pointer" onClick={() => change(false)} disabled={decline.isPending}>
                                Keep it
                            </Button>
                            <Button type="submit" variant="destructive" className="cursor-pointer" disabled={decline.isPending}>
                                {decline.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                                Decline project
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
