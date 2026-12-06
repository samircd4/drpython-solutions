'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Clock, Loader2, MessageSquareWarning } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { useReviewService } from '@/hooks/useAdminServices';
import { reviewNoteSchema } from '@/lib/schemas/services';

const when = (iso) =>
    iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null;

function RequestChangesDialog({ service, open, onOpenChange }) {
    const review = useReviewService();
    const form = useForm({ resolver: zodResolver(reviewNoteSchema), defaultValues: { note: service.review_note ?? '' } });
    const onSubmit = ({ note }) =>
        review.mutate(
            { id: service.id, decision: 'reject', note },
            {
                onSuccess: () => onOpenChange(false),
                onError: (err) => form.setError('note', { message: err?.data?.note?.[0] || err?.message || 'Could not send. Try again.' }),
            },
        );
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Request changes</DialogTitle>
                    <DialogDescription>
                        The listing stays hidden. The seller sees your note, edits the listing and sends it back for review.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form id="review-note" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
                        <FormField
                            control={form.control}
                            name="note"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Note to the seller</FormLabel>
                                    <FormControl>
                                        <Textarea rows={4} placeholder="e.g. The Basic price looks wrong, and the cover image is blurry." {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </form>
                </Form>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button type="submit" form="review-note" disabled={review.isPending}>
                        {review.isPending && <Loader2 className="animate-spin" />}
                        Send to seller
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Staff: shown above the editor while a seller's listing waits for review (or was sent back).
 * Approve publishes the saved version, so it's disabled while the editor has unsaved edits.
 */
export function AdminReviewBar({ service, dirty }) {
    const review = useReviewService();
    const [open, setOpen] = useState(false);
    const status = service?.approval_status;
    if (status !== 'pending' && status !== 'rejected') return null;
    const seller = service.seller?.name || service.seller_username || 'A seller';

    return (
        <Alert className="border-primary/40">
            {status === 'pending' ? <Clock /> : <MessageSquareWarning />}
            <AlertTitle>{status === 'pending' ? 'Waiting for your review' : 'Changes requested'}</AlertTitle>
            <AlertDescription className="space-y-3">
                <p>
                    {status === 'pending'
                        ? `${seller} sent this listing${service.submitted_at ? ` on ${when(service.submitted_at)}` : ''}. It isn't on the marketplace until you approve it.`
                        : `You sent it back${service.reviewed_at ? ` on ${when(service.reviewed_at)}` : ''}: "${service.review_note}". It returns here when ${seller} edits it.`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        type="button"
                        size="sm"
                        disabled={dirty || review.isPending}
                        onClick={() => review.mutate({ id: service.id, decision: 'approve' })}
                    >
                        {review.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                        Approve and publish
                    </Button>
                    {status === 'pending' && (
                        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)} disabled={review.isPending}>
                            Request changes
                        </Button>
                    )}
                    {dirty && <span className="text-xs text-muted-foreground">Save your edits first; approving publishes the saved version.</span>}
                </div>
            </AlertDescription>
            {open && <RequestChangesDialog service={service} open={open} onOpenChange={setOpen} />}
        </Alert>
    );
}

/** Seller: where their listing stands in review. */
export function SellerReviewNotice({ service }) {
    const status = service?.approval_status;
    if (status === 'pending') {
        return (
            <Alert>
                <Clock />
                <AlertTitle>Waiting for review</AlertTitle>
                <AlertDescription>
                    An admin checks this listing before it goes live{service.submitted_at ? ` (sent ${when(service.submitted_at)})` : ''}. You can still edit it.
                </AlertDescription>
            </Alert>
        );
    }
    if (status === 'rejected') {
        return (
            <Alert variant="destructive">
                <MessageSquareWarning />
                <AlertTitle>Changes requested</AlertTitle>
                <AlertDescription>
                    <p>{service.review_note}</p>
                    <p>Make the changes and submit it again.</p>
                </AlertDescription>
            </Alert>
        );
    }
    return null;
}
