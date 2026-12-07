'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import DateField from '@/components/admin/DateField';
import LineItemsField from '@/components/billing/LineItemsField';
import { useSendSellerInvoice } from '@/hooks/useSellerProjectBilling';
import { emptySellerInvoice, sellerInvoiceSchema } from '@/lib/schemas/billing';

const FIELDS = ['due_date', 'notes', 'items'];
const fresh = () => structuredClone(emptySellerInvoice);

/** Seller: create an invoice for the project and send it to the client. The project page refreshes itself (useSendSellerInvoice). */
export default function SellerInvoiceDialog({ open, onOpenChange, project, onSent }) {
    const send = useSendSellerInvoice(project?.id);
    const form = useForm({ resolver: zodResolver(sellerInvoiceSchema), defaultValues: fresh() });

    function close(next) {
        if (send.isPending) return;
        if (!next) form.reset(fresh());
        onOpenChange(next);
    }

    const onSubmit = (values) =>
        send.mutate(values, {
            onSuccess: (invoice) => {
                onSent?.(invoice);
                close(false);
            },
            onError: (err) => {
                for (const [field, msg] of Object.entries(err?.data ?? {})) {
                    if (FIELDS.includes(field)) {
                        form.setError(field === 'items' ? 'items.root' : field, { message: Array.isArray(msg) ? msg[0] : String(msg) });
                    }
                }
            },
        });

    const clientName = project?.client_name || project?.client_profile?.contact_name;

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Send invoice</DialogTitle>
                    <DialogDescription>
                        It goes straight to {clientName || 'the client'}&apos;s Billing tab. The total is worked out from the lines below.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <LineItemsField control={form.control} errors={form.formState.errors} disabled={send.isPending} />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField
                                control={form.control}
                                name="due_date"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Due date (optional)</FormLabel>
                                        <FormControl>
                                            <DateField value={field.value} onChange={field.onChange} placeholder="No due date" disabled={send.isPending} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Notes (optional)</FormLabel>
                                    <FormControl>
                                        <Textarea rows={3} placeholder="Payment terms, references…" {...field} disabled={send.isPending} />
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
                                Send invoice
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
