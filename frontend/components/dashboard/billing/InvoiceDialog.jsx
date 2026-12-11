'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CreditCard, Loader2, Plus, Printer, Send } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import StatusBadge from '@/components/admin/StatusBadge';
import { useAddSellerInvoiceItem, useSendDraftSellerInvoice } from '@/hooks/useSellerProjectBilling';
import { emptyInvoiceItem, invoiceItemSchema } from '@/lib/schemas/billing';
import { canPayInvoice } from '@/lib/utils/billing-utils';
import { centsToMoney, invoicePaymentLabel } from '@/lib/utils/formatters';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

function Fact({ label, children }) {
    return (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 text-sm font-medium text-foreground">{children}</dd>
        </div>
    );
}

/** Seller: add one line to a draft or sent invoice. The server recalculates the total. */
function AddItemForm({ invoice }) {
    const add = useAddSellerInvoiceItem();
    const form = useForm({ resolver: zodResolver(invoiceItemSchema), defaultValues: emptyInvoiceItem });

    const onSubmit = (values) =>
        add.mutate(
            { projectId: invoice._projectId, invoiceId: invoice.id, values },
            { onSuccess: () => form.reset(emptyInvoiceItem) },
        );

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-3" aria-label="Add a line">
                <p className="text-sm font-medium text-foreground">Add a line</p>
                <div className="grid gap-3 sm:grid-cols-[1fr_5rem_7rem_auto] sm:items-start">
                    <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description</FormLabel>
                                <FormControl>
                                    <Input placeholder="Extra revision round" {...field} disabled={add.isPending} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="quantity"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Qty</FormLabel>
                                <FormControl>
                                    <Input type="number" inputMode="numeric" min={1} step={1} {...field} disabled={add.isPending} />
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
                                <FormLabel>Price (USD)</FormLabel>
                                <FormControl>
                                    <Input type="number" inputMode="decimal" min={0} step="0.01" placeholder="150" {...field} disabled={add.isPending} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="submit" variant="outline" disabled={add.isPending} className="sm:mt-[22px]">
                        {add.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
                        Add
                    </Button>
                </div>
            </form>
        </Form>
    );
}

/**
 * One invoice: facts, line items and actions. Buyers print and pay; sellers print, send a draft
 * and add lines while it is unpaid. `invoice` comes from the live billing query, so it refreshes
 * after every action.
 */
export default function InvoiceDialog({ invoice, isSellerView, onOpenChange, onPrint, onPay, payPending }) {
    const sendDraft = useSendDraftSellerInvoice();
    const currency = (invoice?.currency || 'usd').toUpperCase();
    const money = (cents) => `${currency} ${centsToMoney(cents)}`;
    const items = invoice?.items || [];
    const open = Boolean(invoice);
    const editable = invoice && invoice.status !== 'paid' && invoice.status !== 'void';

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                {invoice && (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex flex-wrap items-center gap-2 pr-8">
                                Invoice {invoice.number || `#${invoice.id}`}
                                <StatusBadge status={isSellerView ? invoice.status : invoicePaymentLabel(invoice.status)} />
                            </DialogTitle>
                            <DialogDescription>{invoice._projectTitle || 'Project'}</DialogDescription>
                        </DialogHeader>

                        <dl className="grid gap-2 sm:grid-cols-3">
                            <Fact label="Issued">{invoice.status === 'draft' && !invoice.issued_at ? 'Not sent yet' : formatDate(invoice.issued_at || invoice.created_at)}</Fact>
                            <Fact label="Due">{invoice.due_date ? new Date(`${invoice.due_date}T00:00`).toLocaleDateString() : 'No due date'}</Fact>
                            <Fact label="Total">
                                <span className="tabular-nums text-primary">{money(invoice.amount_total_cents)}</span>
                            </Fact>
                        </dl>

                        <div className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="pl-3">Item</TableHead>
                                        <TableHead className="text-right">Qty</TableHead>
                                        <TableHead className="hidden text-right sm:table-cell">Unit</TableHead>
                                        <TableHead className="pr-3 text-right">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {items.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                                                No line items yet.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        items.map((it) => (
                                            <TableRow key={it.id}>
                                                <TableCell className="pl-3 whitespace-normal text-foreground">{it.description}</TableCell>
                                                <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                                                <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{money(it.unit_amount_cents)}</TableCell>
                                                <TableCell className="pr-3 text-right tabular-nums">{money(it.amount_cents)}</TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                                {items.length > 0 && (
                                    <TableFooter>
                                        <TableRow>
                                            <TableCell colSpan={3} className="hidden pl-3 sm:table-cell">Total</TableCell>
                                            <TableCell colSpan={2} className="pl-3 sm:hidden">Total</TableCell>
                                            <TableCell className="pr-3 text-right tabular-nums">{money(invoice.amount_total_cents)}</TableCell>
                                        </TableRow>
                                    </TableFooter>
                                )}
                            </Table>
                        </div>

                        {invoice.notes && (
                            <div>
                                <p className="text-sm font-medium text-foreground">Notes</p>
                                <p className="mt-1 text-sm whitespace-pre-wrap text-muted-foreground">{invoice.notes}</p>
                            </div>
                        )}

                        {isSellerView && editable && (
                            <>
                                <Separator />
                                <AddItemForm key={invoice.id} invoice={invoice} />
                            </>
                        )}

                        <DialogFooter className="gap-2">
                            {/* The PDF is client-only (/client/invoices/{id}/pdf/ 404s for the seller). */}
                            {!isSellerView && (
                                <Button variant="outline" onClick={() => onPrint(invoice)}>
                                    <Printer /> PDF / Print
                                </Button>
                            )}
                            {isSellerView && invoice.status === 'draft' && (
                                <Button
                                    disabled={sendDraft.isPending}
                                    onClick={() => sendDraft.mutate({ projectId: invoice._projectId, invoiceId: invoice.id })}
                                >
                                    {sendDraft.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                                    Send to client
                                </Button>
                            )}
                            {!isSellerView && canPayInvoice(invoice.status) && (
                                <Button disabled={payPending} onClick={() => onPay(invoice)}>
                                    {payPending ? <Loader2 className="animate-spin" /> : <CreditCard />}
                                    Pay {money(invoice.amount_total_cents)}
                                </Button>
                            )}
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
