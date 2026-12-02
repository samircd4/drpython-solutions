'use client';

import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Plus, Trash2 } from 'lucide-react';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import DateField from '@/components/admin/DateField';
import { useAdminProjectOptions, useCreateInvoice } from '@/hooks/useAdminBilling';
import { emptyInvoiceItem, formatCents, invoiceSchema, toCents } from '@/lib/schemas/billing';

const DEFAULTS = { project: '', due_date: '', notes: '', items: [emptyInvoiceItem] };

function LiveTotal({ control }) {
    const items = useWatch({ control, name: 'items' }) ?? [];
    const cents = items.reduce((sum, i) => {
        const q = Number(i?.quantity) || 0;
        const p = Number(i?.price) || 0;
        return sum + q * toCents(p);
    }, 0);
    return (
        <p className="text-sm text-muted-foreground">
            Total <span className="font-medium tabular-nums text-foreground">{formatCents(cents)}</span>
        </p>
    );
}

/**
 * "New invoice": project, due date, notes and line items. Creates a draft.
 * Pass `project` ({ id, title }) to fix the project (from a project page); the picker is hidden.
 */
export default function CreateInvoiceDialog({ open, onOpenChange, project }) {
    const fixed = Boolean(project);
    const defaults = fixed ? { ...DEFAULTS, project: String(project.id) } : DEFAULTS;
    const projects = useAdminProjectOptions({ enabled: open && !fixed });
    const create = useCreateInvoice();
    const form = useForm({ resolver: zodResolver(invoiceSchema), defaultValues: defaults });
    const items = useFieldArray({ control: form.control, name: 'items' });

    function close(next) {
        if (create.isPending) return;
        if (!next) form.reset(defaults);
        onOpenChange(next);
    }

    const onSubmit = (values) =>
        create.mutate(values, {
            onSuccess: () => close(false),
            onError: (err) => {
                if (err?.partialInvoice) return close(false); // draft exists; the toast explains
                for (const [field, msg] of Object.entries(err?.data ?? {})) {
                    if (field in DEFAULTS) form.setError(field, { message: Array.isArray(msg) ? msg[0] : String(msg) });
                }
            },
        });

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>New invoice</DialogTitle>
                    <DialogDescription>
                        {fixed ? `For ${project.title}. ` : ''}It&apos;s saved as a draft. Send it when it&apos;s ready.
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {!fixed && (
                                <FormField
                                    control={form.control}
                                    name="project"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Project</FormLabel>
                                            <Select
                                                value={field.value}
                                                onValueChange={field.onChange}
                                                disabled={projects.isPending}
                                            >
                                                <FormControl>
                                                    <SelectTrigger className="h-9 w-full">
                                                        <SelectValue
                                                            placeholder={
                                                                projects.isPending
                                                                    ? 'Loading projects…'
                                                                    : 'Pick a project'
                                                            }
                                                        />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {(projects.data ?? []).map((p) => (
                                                        <SelectItem key={p.id} value={String(p.id)}>
                                                            {p.title} · {p.client_name || p.id}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                            <FormField
                                control={form.control}
                                name="due_date"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Due date (optional)</FormLabel>
                                        <FormControl>
                                            <DateField
                                                value={field.value}
                                                onChange={field.onChange}
                                                placeholder="No due date"
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <fieldset className="space-y-2">
                            <legend className="text-sm font-medium text-foreground">Line items</legend>
                            {items.fields.map((row, index) => (
                                <div key={row.id} className="grid grid-cols-[1fr_4.5rem_8rem_auto] items-start gap-2">
                                    <FormField
                                        control={form.control}
                                        name={`items.${index}.description`}
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="sr-only">Description, line {index + 1}</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="Description" className="h-9" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name={`items.${index}.quantity`}
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="sr-only">Quantity, line {index + 1}</FormLabel>
                                                <FormControl>
                                                    <Input
                                                        type="number"
                                                        inputMode="numeric"
                                                        min={1}
                                                        step={1}
                                                        className="h-9"
                                                        {...field}
                                                    />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name={`items.${index}.price`}
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="sr-only">
                                                    Unit price in dollars, line {index + 1}
                                                </FormLabel>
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
                            {form.formState.errors.items?.root?.message || form.formState.errors.items?.message ? (
                                <p className="text-sm text-destructive dark:text-red-400">
                                    {form.formState.errors.items?.root?.message || form.formState.errors.items?.message}
                                </p>
                            ) : null}
                            <div className="flex items-center justify-between">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => items.append(emptyInvoiceItem)}
                                >
                                    <Plus />
                                    Add line
                                </Button>
                                <LiveTotal control={form.control} />
                            </div>
                        </fieldset>

                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Notes (optional)</FormLabel>
                                    <FormControl>
                                        <Textarea rows={3} placeholder="Payment terms, references…" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => close(false)}
                                disabled={create.isPending}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" disabled={create.isPending}>
                                {create.isPending && <Loader2 className="animate-spin" />}
                                Create draft
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
