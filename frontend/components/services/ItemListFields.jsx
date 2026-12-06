'use client';

import { useFieldArray } from 'react-hook-form';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { SERVICE_LIMITS } from '@/lib/schemas/services';

function RowActions({ index, count, move, remove, disabled, label }) {
    return (
        <div className="flex shrink-0 items-center">
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                onClick={() => move(index, index - 1)}
                disabled={disabled || index === 0}
                aria-label={`Move ${label} up`}
            >
                <ArrowUp />
            </Button>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                onClick={() => move(index, index + 1)}
                disabled={disabled || index === count - 1}
                aria-label={`Move ${label} down`}
            >
                <ArrowDown />
            </Button>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-destructive"
                onClick={() => remove(index)}
                disabled={disabled}
                aria-label={`Remove ${label}`}
            >
                <Trash2 />
            </Button>
        </div>
    );
}

/** The list's own error (e.g. "Add at most 20 questions."), as opposed to a row's. */
function ListError({ error }) {
    const message = error?.message ?? error?.root?.message;
    return message ? <p className="text-sm text-destructive dark:text-red-400">{message}</p> : null;
}

/** Questions and answers shown in the FAQ accordion on the service page. */
export function FaqFields({ control, errors, disabled }) {
    const { fields, append, remove, move } = useFieldArray({ control, name: 'faqs' });
    const full = fields.length >= SERVICE_LIMITS.faqs;
    return (
        <div className="space-y-3">
            {fields.length === 0 && <p className="text-sm text-muted-foreground">No questions yet.</p>}
            {fields.map((row, index) => (
                <div key={row.id} role="group" aria-label={`Question ${index + 1}`} className="space-y-3 rounded-md border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-muted-foreground">Question {index + 1}</p>
                        <RowActions
                            index={index}
                            count={fields.length}
                            move={move}
                            remove={remove}
                            disabled={disabled}
                            label={`question ${index + 1}`}
                        />
                    </div>
                    <FormField
                        control={control}
                        name={`faqs.${index}.q`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Question</FormLabel>
                                <FormControl>
                                    <Input className="h-9" placeholder="What do I get at the end?" disabled={disabled} {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name={`faqs.${index}.a`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Answer</FormLabel>
                                <FormControl>
                                    <Textarea rows={3} placeholder="The answer" disabled={disabled} {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>
            ))}
            <ListError error={errors?.faqs} />
            <Button type="button" variant="outline" size="sm" onClick={() => append({ q: '', a: '' })} disabled={disabled || full}>
                <Plus />
                Add question
            </Button>
        </div>
    );
}

/** Numbered delivery steps. The server renumbers them in this order. */
export function RoadmapFields({ control, errors, disabled }) {
    const { fields, append, remove, move } = useFieldArray({ control, name: 'roadmap' });
    const full = fields.length >= SERVICE_LIMITS.roadmap;
    return (
        <div className="space-y-3">
            {fields.length === 0 && <p className="text-sm text-muted-foreground">No steps yet.</p>}
            {fields.length > 0 && (
                <ol className="space-y-3">
                    {fields.map((row, index) => (
                        <li key={row.id} className="space-y-3 rounded-md border border-border p-3">
                            <div className="flex items-center justify-between gap-2">
                                <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                                    <span
                                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-semibold text-primary"
                                        aria-hidden
                                    >
                                        {index + 1}
                                    </span>
                                    Step {index + 1}
                                </p>
                                <RowActions
                                    index={index}
                                    count={fields.length}
                                    move={move}
                                    remove={remove}
                                    disabled={disabled}
                                    label={`step ${index + 1}`}
                                />
                            </div>
                            <FormField
                                control={control}
                                name={`roadmap.${index}.title`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="sr-only">Step {index + 1} title</FormLabel>
                                        <FormControl>
                                            <Input className="h-9" placeholder="Requirements call" disabled={disabled} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={control}
                                name={`roadmap.${index}.desc`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="sr-only">Step {index + 1} description</FormLabel>
                                        <FormControl>
                                            <Textarea rows={2} placeholder="What happens in this step (optional)" disabled={disabled} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </li>
                    ))}
                </ol>
            )}
            <ListError error={errors?.roadmap} />
            <Button type="button" variant="outline" size="sm" onClick={() => append({ title: '', desc: '' })} disabled={disabled || full}>
                <Plus />
                Add step
            </Button>
        </div>
    );
}
