'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2, Plus, Printer, Send, Trash2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import StatusBadge from '@/components/admin/StatusBadge';
import { useAddInvoiceItem, useDeleteInvoiceItem, useInvoiceAction } from '@/hooks/useAdminBilling';
import { emptyInvoiceItem, formatCents, invoiceItemSchema } from '@/lib/schemas/billing';

function AddItemForm({ invoiceId }) {
    const add = useAddInvoiceItem();
    const form = useForm({ resolver: zodResolver(invoiceItemSchema), defaultValues: emptyInvoiceItem });
    const onSubmit = (item) => add.mutate({ invoiceId, item }, { onSuccess: () => form.reset(emptyInvoiceItem) });

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2" noValidate aria-label="Add a line item">
                <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>New line item</FormLabel>
                            <FormControl>
                                <Input placeholder="Description" className="h-9" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <div className="grid grid-cols-[5rem_1fr_auto] items-start gap-2">
                    <FormField
                        control={form.control}
                        name="quantity"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Quantity</FormLabel>
                                <FormControl>
                                    <Input type="number" inputMode="numeric" min={1} step={1} className="h-9" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="price"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Unit price in dollars</FormLabel>
                                <FormControl>
                                    <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="$ each" className="h-9" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="submit" variant="outline" className="h-9" disabled={add.isPending}>
                        {add.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
                        Add
                    </Button>
                </div>
            </form>
        </Form>
    );
}

/** Invoice details. Line items can be changed while the invoice is a draft. */
export default function InvoiceSheet({ invoice, onOpenChange, onPrint }) {
    const action = useInvoiceAction();
    const removeItem = useDeleteInvoiceItem();
    const isDraft = invoice?.status === 'draft';
    const busy = action.isPending;

    return (
        <Sheet open={Boolean(invoice)} onOpenChange={onOpenChange}>
            <SheetContent className="w-full gap-0 sm:max-w-lg">
                {invoice && (
                    <>
                        <SheetHeader className="border-b border-border">
                            <SheetTitle className="flex items-center gap-2">
                                {invoice.number || `Invoice ${invoice.id}`}
                                <StatusBadge status={invoice.status} />
                            </SheetTitle>
                            <SheetDescription>
                                {invoice.project_title || 'No project'} · {invoice.client_name || 'No client'}
                            </SheetDescription>
                        </SheetHeader>

                        <div className="flex-1 space-y-5 overflow-y-auto p-4">
                            <dl className="grid grid-cols-2 gap-3 text-sm">
                                {[
                                    ['Project', <span key="p" className="font-mono">{invoice.project}</span>],
                                    ['Created', invoice.created_at ? new Date(invoice.created_at).toLocaleDateString() : '—'],
                                    ['Due', invoice.due_date || '—'],
                                    ['Total', <span key="t" className="tabular-nums">{formatCents(invoice.amount_total_cents)}</span>],
                                ].map(([label, value]) => (
                                    <div key={label} className="rounded-md border border-border p-2.5">
                                        <dt className="text-xs text-muted-foreground">{label}</dt>
                                        <dd className="mt-0.5 text-foreground">{value}</dd>
                                    </div>
                                ))}
                            </dl>

                            <section className="space-y-2">
                                <h3 className="text-sm font-medium text-foreground">Line items</h3>
                                {invoice.items?.length ? (
                                    <ul className="divide-y divide-border rounded-md border border-border">
                                        {invoice.items.map((item) => (
                                            <li key={item.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-foreground">{item.description}</div>
                                                    <div className="text-xs text-muted-foreground tabular-nums">
                                                        {item.quantity} × {formatCents(item.unit_amount_cents)}
                                                    </div>
                                                </div>
                                                <span className="tabular-nums text-foreground">
                                                    {formatCents(item.quantity * item.unit_amount_cents)}
                                                </span>
                                                {isDraft && (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="size-9"
                                                        disabled={removeItem.isPending}
                                                        onClick={() => removeItem.mutate({ invoiceId: invoice.id, itemId: item.id })}
                                                        aria-label={`Remove ${item.description}`}
                                                    >
                                                        <Trash2 />
                                                    </Button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="text-sm text-muted-foreground">No line items yet.</p>
                                )}
                                {isDraft && (
                                    <>
                                        <Separator className="my-3" />
                                        <AddItemForm invoiceId={invoice.id} />
                                    </>
                                )}
                            </section>

                            {invoice.notes && (
                                <section>
                                    <h3 className="mb-1 text-sm font-medium text-foreground">Notes</h3>
                                    <p className="text-sm whitespace-pre-line text-muted-foreground">{invoice.notes}</p>
                                </section>
                            )}
                        </div>

                        <SheetFooter className="flex-row flex-wrap border-t border-border">
                            <Button variant="outline" onClick={() => onPrint(invoice)}>
                                <Printer />
                                Print / PDF
                            </Button>
                            {invoice.status === 'draft' && (
                                <Button disabled={busy || !invoice.items?.length} onClick={() => action.mutate({ action: 'send', id: invoice.id })}>
                                    {busy ? <Loader2 className="animate-spin" /> : <Send />}
                                    Send to client
                                </Button>
                            )}
                            {invoice.status === 'sent' && (
                                <Button disabled={busy} onClick={() => action.mutate({ action: 'markPaid', id: invoice.id })}>
                                    {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                                    Mark paid
                                </Button>
                            )}
                            {invoice.status === 'paid' && (
                                <Button variant="outline" disabled={busy} onClick={() => action.mutate({ action: 'markUnpaid', id: invoice.id })}>
                                    {busy ? <Loader2 className="animate-spin" /> : <XCircle />}
                                    Mark unpaid
                                </Button>
                            )}
                        </SheetFooter>
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}
