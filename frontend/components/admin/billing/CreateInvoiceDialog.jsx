'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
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
import LineItemsField from '@/components/billing/LineItemsField';
import { useAdminProjectOptions, useCreateInvoice } from '@/hooks/useAdminBilling';
import { emptyInvoiceItem, invoiceSchema } from '@/lib/schemas/billing';

const DEFAULTS = { project: '', due_date: '', notes: '', items: [emptyInvoiceItem] };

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

                        <LineItemsField control={form.control} errors={form.formState.errors} />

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
