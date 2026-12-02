'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, Loader2, StickyNote, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { EmptyState } from '@/components/admin/PageState';
import { useAddNote, useDeleteNote } from '@/hooks/useAdminProjects';
import { noteSchema } from '@/lib/schemas/admin-project';

// The API stores notes as activity entries prefixed "📝 Note: " (AdminProjectAddNoteView).
const NOTE_PREFIX = /^📝\s*Note:\s*/u;
export const isNote = (a) => NOTE_PREFIX.test(a?.action_text ?? '');
export const noteText = (a) => (a?.action_text ?? '').replace(NOTE_PREFIX, '');

function NoteForm({ projectId }) {
    const add = useAddNote(projectId);
    const form = useForm({ resolver: zodResolver(noteSchema), defaultValues: { text: '' } });
    const onSubmit = ({ text }) => add.mutate(text, { onSuccess: () => form.reset({ text: '' }) });
    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2" noValidate>
                <FormField
                    control={form.control}
                    name="text"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Internal note</FormLabel>
                            <FormControl>
                                <Textarea rows={2} placeholder="Only staff see notes." {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={add.isPending}>
                        {add.isPending ? <Loader2 className="animate-spin" /> : <StickyNote />}
                        Add note
                    </Button>
                </div>
            </form>
        </Form>
    );
}

export default function ActivityPanel({ project }) {
    const activities = project.activities ?? [];
    const del = useDeleteNote(project.id);
    const [toDelete, setToDelete] = useState(null);

    return (
        <div className="space-y-5">
            <NoteForm projectId={project.id} />

            {activities.length === 0 ? (
                <EmptyState icon={Activity} title="No activity yet" className="py-6" />
            ) : (
                <ol className="relative space-y-4 border-l border-border pl-5" aria-label="Activity">
                    {activities.map((a) => {
                        const note = isNote(a);
                        return (
                            <li key={a.id} className="relative">
                                <span
                                    aria-hidden
                                    className={`absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full border-2 border-background ${note ? 'bg-yellow-400' : 'bg-muted-foreground/60'}`}
                                />
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        {note && (
                                            <Badge variant="outline" className="mb-1 border-yellow-500/20 bg-yellow-500/10 text-yellow-400">
                                                Note
                                            </Badge>
                                        )}
                                        <p className="text-sm whitespace-pre-line text-foreground">{note ? noteText(a) : a.action_text}</p>
                                        <time dateTime={a.timestamp} className="text-xs text-muted-foreground">
                                            {new Date(a.timestamp).toLocaleString()}
                                        </time>
                                    </div>
                                    {note && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="size-8"
                                            onClick={() => setToDelete(a)}
                                            aria-label="Delete note"
                                        >
                                            <Trash2 />
                                        </Button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}

            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(o) => !o && setToDelete(null)}
                title="Delete this note?"
                description="It is removed from the activity log for good."
                confirmLabel="Delete note"
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}
