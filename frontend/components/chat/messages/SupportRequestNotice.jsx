'use client';

import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Hourglass, LifeBuoy, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Textarea } from '@/components/ui/textarea';
import { useCancelChatSupport, useRequestChatSupport } from '@/hooks/useMemberChat';
import { SUPPORT_REASON_MAX, supportRequestSchema } from '@/lib/schemas/chat';
import { sendErrorMessage } from '@/lib/chat-messages';

const BAR = 'flex shrink-0 items-center gap-2 border-b border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground md:px-4';

/**
 * The line under the header of a client↔seller conversation: Dr Python may review it, and
 * either side can ask Dr Python Support to join (`support` is the thread's open request,
 * or null). Without a `threadId` (a conversation not started yet) only the notice shows.
 */
export default function SupportRequestNotice({ mode, threadId, support, meId, otherRole }) {
    const [open, setOpen] = useState(false);
    const cancel = useCancelChatSupport(mode);

    if (support?.status === 'joined') {
        return (
            <p className={BAR} role="status">
                <LifeBuoy className="size-3.5 shrink-0 text-brand-ink" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    <span className="font-medium text-foreground">Dr Python Support is in this conversation.</span>{' '}
                    They can read it and reply until the issue is resolved.
                </span>
            </p>
        );
    }

    if (support?.status === 'pending') {
        const mine = support.requested_by_id === meId;
        return (
            <div className={BAR} role="status">
                <Hourglass className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    {mine
                        ? 'You asked Dr Python Support to join. They will be with you soon.'
                        : `The ${otherRole} asked Dr Python Support to join. They will be with you soon.`}
                </span>
                {mine && (
                    <Button
                        variant="link"
                        size="xs"
                        className="h-auto shrink-0 cursor-pointer p-0 text-xs"
                        disabled={cancel.isPending}
                        onClick={() =>
                            cancel.mutate(
                                { threadId },
                                { onError: (err) => toast.error(sendErrorMessage(err)) },
                            )
                        }
                    >
                        {cancel.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                        Cancel request
                    </Button>
                )}
            </div>
        );
    }

    return (
        <div className={BAR}>
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
            {/* Phones get the short line, so the bar stays one row above the messages. */}
            <span className="min-w-0 flex-1">
                <span className="sm:hidden">May be reviewed for disputes.</span>
                <span className="hidden sm:inline">Dr Python may review conversations to resolve disputes.</span>
            </span>
            {threadId != null && (
                <>
                    <Button variant="outline" size="xs" className="shrink-0 cursor-pointer" onClick={() => setOpen(true)}>
                        <LifeBuoy aria-hidden="true" />
                        Ask support to join
                    </Button>
                    <RequestSupportDialog mode={mode} threadId={threadId} open={open} onOpenChange={setOpen} />
                </>
            )}
        </div>
    );
}

function RequestSupportDialog({ mode, threadId, open, onOpenChange }) {
    const requestSupport = useRequestChatSupport(mode);
    const form = useForm({ resolver: zodResolver(supportRequestSchema), defaultValues: { reason: '' } });
    const reason = useWatch({ control: form.control, name: 'reason' }) ?? '';

    useEffect(() => {
        if (open) form.reset({ reason: '' });
    }, [open, form]);

    const onSubmit = ({ reason: value }) =>
        requestSupport.mutate(
            { threadId, reason: value },
            {
                onSuccess: () => {
                    onOpenChange(false);
                    toast.success('Dr Python Support has been asked to join.');
                },
                onError: (err) => {
                    const fieldError = err?.data?.reason;
                    if (fieldError) form.setError('reason', { message: Array.isArray(fieldError) ? fieldError[0] : String(fieldError) });
                    else form.setError('root', { message: sendErrorMessage(err) });
                },
            },
        );

    return (
        <Dialog open={open} onOpenChange={(o) => !requestSupport.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Ask Dr Python Support to join?</DialogTitle>
                    <DialogDescription>
                        Someone from our team will join this conversation to help resolve the issue. They can read
                        the whole conversation and reply here until it&apos;s resolved. You both see when they join.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <FormField
                            control={form.control}
                            name="reason"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>What do you need help with? (optional)</FormLabel>
                                    <FormControl>
                                        <Textarea
                                            rows={4}
                                            maxLength={SUPPORT_REASON_MAX}
                                            placeholder="For example: the delivery doesn't match what we agreed."
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        Only Dr Python Support sees this. {reason.length}/{SUPPORT_REASON_MAX}
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        {form.formState.errors.root?.message && (
                            <Alert variant="destructive">
                                <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                            </Alert>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                className="cursor-pointer"
                                onClick={() => onOpenChange(false)}
                                disabled={requestSupport.isPending}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" className="cursor-pointer" disabled={requestSupport.isPending}>
                                {requestSupport.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                                Ask support to join
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
