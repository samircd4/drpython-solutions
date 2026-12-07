'use client';

import { useFieldArray, useWatch } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { emptyInvoiceItem, formatCents, toCents } from '@/lib/schemas/billing';

function LiveTotal({ control }) {
    const items = useWatch({ control, name: 'items' }) ?? [];
    const cents = items.reduce((sum, i) => {
        const q = Number(i?.quantity) || 0;
        const p = Number(i?.price) || 0;
        return sum + q * toCents(p);
    }, 0);
    return (
        <p className="text-sm text-muted-foreground" aria-live="polite">
            Total <span className="font-medium tabular-nums text-foreground">{formatCents(cents)}</span>
        </p>
    );
}

/**
 * Invoice line items (description, quantity, unit price in dollars) with a live total.
 * Used inside a shadcn <Form> whose values have `items` (invoiceItemSchema rows).
 * Shared by the admin "New invoice" dialog and the seller "Send invoice" dialog.
 */
export default function LineItemsField({ control, errors, disabled }) {
    const items = useFieldArray({ control, name: 'items' });
    const listError = errors?.items?.root?.message || errors?.items?.message;

    return (
        <fieldset className="space-y-2" disabled={disabled}>
            <legend className="text-sm font-medium text-foreground">Line items</legend>
            {items.fields.map((row, index) => (
                <div key={row.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_8rem_auto]">
                    <FormField
                        control={control}
                        name={`items.${index}.description`}
                        render={({ field }) => (
                            // Full row on phones; quantity, price and delete go underneath.
                            <FormItem className="col-span-3 sm:col-span-1">
                                <FormLabel className="sr-only">Description, line {index + 1}</FormLabel>
                                <FormControl>
                                    <Input placeholder="Description" className="h-9" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name={`items.${index}.quantity`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Quantity, line {index + 1}</FormLabel>
                                <FormControl>
                                    <Input type="number" inputMode="numeric" min={1} step={1} className="h-9" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name={`items.${index}.price`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Unit price in dollars, line {index + 1}</FormLabel>
                                <FormControl>
                                    <Input
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        step="0.01"
                                        placeholder="$ each"
                                        className="h-9"
                                        {...field}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        onClick={() => items.remove(index)}
                        disabled={items.fields.length === 1}
                        aria-label={`Remove line ${index + 1}`}
                    >
                        <Trash2 />
                    </Button>
                </div>
            ))}
            {listError ? <p className="text-sm text-destructive dark:text-red-400">{listError}</p> : null}
            <div className="flex items-center justify-between">
                <Button type="button" variant="outline" size="sm" onClick={() => items.append(emptyInvoiceItem)}>
                    <Plus />
                    Add line
                </Button>
                <LiveTotal control={control} />
            </div>
        </fieldset>
    );
}
