'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDown, ArrowUp, Flag, GripVertical, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import RowActions from '@/components/admin/RowActions';
import { EmptyState } from '@/components/admin/PageState';
import { cn } from '@/lib/utils';
import { useAddMilestone, useDeleteMilestone, useReorderMilestones, useToggleMilestone } from '@/hooks/useAdminProjects';
import { milestoneSchema } from '@/lib/schemas/admin-project';
import { ProgressMeter } from './ProjectBits';

const ADMIN_HOOKS = { useAdd: useAddMilestone, useToggle: useToggleMilestone, useReorder: useReorderMilestones, useDelete: useDeleteMilestone };

function AddMilestoneForm({ projectId, nextIndex, useAdd }) {
    const add = useAdd(projectId);
    const form = useForm({ resolver: zodResolver(milestoneSchema), defaultValues: { label: '' } });
    const onSubmit = ({ label }) =>
        add.mutate({ label, order_index: nextIndex }, { onSuccess: () => form.reset({ label: '' }) });
    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex items-start gap-2" noValidate>
                <FormField
                    control={form.control}
                    name="label"
                    render={({ field }) => (
                        <FormItem className="flex-1">
                            <FormLabel className="sr-only">New milestone</FormLabel>
                            <FormControl>
                                <Input className="h-9" placeholder="Add a milestone, e.g. “Scraper runs on staging”" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <Button type="submit" className="h-9" disabled={add.isPending}>
                    {add.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
                    Add
                </Button>
            </form>
        </Form>
    );
}

/**
 * Milestones with toggle, reorder (drag or menu), add and delete. `hooks` picks the endpoints: the
 * admin hooks by default, `sellerMilestoneHooks` (hooks/useProjectDetail) for the assigned seller.
 * It must not change while mounted.
 */
export default function MilestonesPanel({ project, locked, hooks = ADMIN_HOOKS }) {
    const milestones = [...(project.milestones ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
    const toggle = hooks.useToggle(project.id);
    const reorder = hooks.useReorder(project.id);
    const del = hooks.useDelete(project.id);
    const [toDelete, setToDelete] = useState(null);
    const [dragIndex, setDragIndex] = useState(null);
    const [overIndex, setOverIndex] = useState(null);

    const moveTo = (from, to) => {
        if (to < 0 || to >= milestones.length || from === to) return;
        const next = [...milestones];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        reorder.mutate(next);
    };

    return (
        <div className="space-y-4">
            {milestones.length > 0 && <ProgressMeter project={{ milestones }} />}

            {milestones.length === 0 ? (
                <EmptyState
                    icon={Flag}
                    title="No milestones yet"
                    description={locked ? 'This project is closed.' : 'Break the work into steps the client can follow.'}
                    className="rounded-md border border-dashed border-border py-8"
                />
            ) : (
                <ol className="divide-y divide-border rounded-md border border-border" aria-label="Milestones">
                    {milestones.map((m, i) => (
                        <li
                            key={m.id}
                            draggable={!locked}
                            onDragStart={() => setDragIndex(i)}
                            onDragOver={(e) => {
                                e.preventDefault();
                                if (!locked) setOverIndex(i);
                            }}
                            onDragLeave={() => setOverIndex(null)}
                            onDrop={() => {
                                if (dragIndex !== null) moveTo(dragIndex, i);
                                setDragIndex(null);
                                setOverIndex(null);
                            }}
                            onDragEnd={() => {
                                setDragIndex(null);
                                setOverIndex(null);
                            }}
                            className={cn(
                                'flex items-center gap-3 px-3 py-2 transition-colors duration-150',
                                overIndex === i && dragIndex !== i && 'bg-primary/10',
                                dragIndex === i && 'opacity-50',
                            )}
                        >
                            {!locked && (
                                <GripVertical aria-hidden className="size-4 shrink-0 cursor-grab text-muted-foreground/60 active:cursor-grabbing" />
                            )}
                            <Checkbox
                                id={`ms-${m.id}`}
                                checked={Boolean(m.done)}
                                disabled={locked}
                                onCheckedChange={(done) => toggle.mutate({ milestoneId: m.id, done: Boolean(done) })}
                            />
                            <label
                                htmlFor={`ms-${m.id}`}
                                className={cn('flex-1 text-sm', m.done ? 'text-muted-foreground line-through' : 'text-foreground')}
                            >
                                {m.label}
                            </label>
                            <span className="text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                            {!locked && (
                                <RowActions label={`Actions for milestone ${m.label}`}>
                                    <DropdownMenuItem disabled={i === 0} onSelect={() => moveTo(i, i - 1)}>
                                        <ArrowUp />
                                        Move up
                                    </DropdownMenuItem>
                                    <DropdownMenuItem disabled={i === milestones.length - 1} onSelect={() => moveTo(i, i + 1)}>
                                        <ArrowDown />
                                        Move down
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(m)}>
                                        <Trash2 />
                                        Delete
                                    </DropdownMenuItem>
                                </RowActions>
                            )}
                        </li>
                    ))}
                </ol>
            )}

            {!locked && <AddMilestoneForm projectId={project.id} nextIndex={milestones.length} useAdd={hooks.useAdd} />}

            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(o) => !o && setToDelete(null)}
                title="Delete this milestone?"
                description={toDelete ? `“${toDelete.label}” is removed from the project and the client's view.` : undefined}
                confirmLabel="Delete milestone"
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}
