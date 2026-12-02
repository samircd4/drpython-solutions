'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import DateField from '@/components/admin/DateField';
import { useAdminServices } from '@/hooks/useAdminServices';
import { useUpdateProject } from '@/hooks/useAdminProjects';
import { PRIORITIES, STAGE_LABEL, STAGES } from '@/lib/project-meta';
import { adminProjectSchema, projectToForm } from '@/lib/schemas/admin-project';

const NONE = '__none__';
const FORM_FIELDS = ['title', 'description', 'value', 'deadline', 'stage', 'priority', 'service_id', 'tags'];

export default function EditProjectDialog({ project, open, onOpenChange }) {
    const services = useAdminServices();
    const update = useUpdateProject(project.id);
    const form = useForm({ resolver: zodResolver(adminProjectSchema), defaultValues: projectToForm(project) });

    // Start from the latest saved values each time the dialog opens.
    useEffect(() => {
        if (open) form.reset(projectToForm(project));
    }, [open, project, form]);

    const onSubmit = (values) =>
        update.mutate(values, {
            onSuccess: () => onOpenChange(false),
            onError: (err) => {
                for (const [field, msg] of Object.entries(err?.data ?? {})) {
                    const name = field === 'service' ? 'service_id' : field;
                    if (FORM_FIELDS.includes(name)) form.setError(name, { message: Array.isArray(msg) ? msg[0] : String(msg) });
                }
            },
        });

    return (
        <Dialog open={open} onOpenChange={(o) => !update.isPending && onOpenChange(o)}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Edit project</DialogTitle>
                    <DialogDescription>
                        <span className="font-mono">{project.id}</span> · {project.client_name || 'No client'}
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl>
                                        <Input className="h-9" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField
                                control={form.control}
                                name="stage"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Stage</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange}>
                                            <FormControl>
                                                <SelectTrigger className="h-9 w-full">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {STAGES.map((s) => (
                                                    <SelectItem key={s} value={s}>
                                                        {STAGE_LABEL[s]}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="priority"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Priority</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange}>
                                            <FormControl>
                                                <SelectTrigger className="h-9 w-full">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {PRIORITIES.map((p) => (
                                                    <SelectItem key={p} value={p}>
                                                        {p}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="value"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Contract value (USD)</FormLabel>
                                        <FormControl>
                                            <Input type="number" inputMode="decimal" min={0} step="0.01" className="h-9" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="deadline"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Deadline</FormLabel>
                                        <FormControl>
                                            <DateField value={field.value} onChange={field.onChange} placeholder="No deadline" />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="service_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Service</FormLabel>
                                    <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? '' : v)}>
                                        <FormControl>
                                            <SelectTrigger className="h-9 w-full">
                                                <SelectValue placeholder={services.isPending ? 'Loading…' : 'No service'} />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value={NONE}>No service (custom project)</SelectItem>
                                            {(services.data ?? []).map((s) => (
                                                <SelectItem key={s.id} value={String(s.id)}>
                                                    {s.title}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Brief</FormLabel>
                                    <FormControl>
                                        <Textarea rows={7} className="font-mono text-sm" {...field} />
                                    </FormControl>
                                    <FormDescription>Markdown is supported. The client sees this brief.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="tags"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Tech tags</FormLabel>
                                    <FormControl>
                                        <Input className="h-9" placeholder="Python, Django, Playwright" {...field} />
                                    </FormControl>
                                    <FormDescription>Comma-separated. Each must already exist under CMS → tags.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={update.isPending}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={update.isPending}>
                                {update.isPending && <Loader2 className="animate-spin" />}
                                Save changes
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
