'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * Ordered list of short strings (highlights, badges, package features) with an add box,
 * move up/down and remove on every row. Duplicates (case-insensitive) are refused.
 * `suggestions`: strings offered as one-click "add" chips (those already in the list are hidden).
 * Controlled: `value` is the array, `onChange(next)` gets the new one.
 */
export default function StringListField({
    id,
    value = [],
    onChange,
    disabled,
    max,
    maxLength,
    placeholder = 'Add an item',
    noun = 'item',
    suggestions = [],
    suggestionsLabel = 'Suggestions',
    ...aria
}) {
    const [draft, setDraft] = useState('');
    const [error, setError] = useState('');
    const full = max != null && value.length >= max;
    const taken = new Set(value.map((v) => v.toLowerCase()));
    const offered = suggestions.filter((s) => s && !taken.has(s.toLowerCase()));

    function add(raw) {
        const v = String(raw ?? '').trim();
        if (!v) return;
        if (taken.has(v.toLowerCase())) return setError(`That ${noun} is already in the list.`);
        if (maxLength && v.length > maxLength) return setError(`Keep each ${noun} under ${maxLength} characters.`);
        if (full) return setError(`Add at most ${max} ${noun}s.`);
        onChange([...value, v]);
        setDraft('');
        setError('');
    }

    const move = (from, to) => {
        const next = [...value];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        onChange(next);
    };

    return (
        <div className="space-y-2">
            {value.length > 0 && (
                <ol className="divide-y divide-border rounded-md border border-border">
                    {value.map((item, index) => (
                        <li key={`${item}-${index}`} className="flex items-center gap-1 py-1 pr-1 pl-3 text-sm">
                            <span className="min-w-0 flex-1 break-words">{item}</span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground"
                                onClick={() => move(index, index - 1)}
                                disabled={disabled || index === 0}
                                aria-label={`Move "${item}" up`}
                            >
                                <ArrowUp />
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground"
                                onClick={() => move(index, index + 1)}
                                disabled={disabled || index === value.length - 1}
                                aria-label={`Move "${item}" down`}
                            >
                                <ArrowDown />
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-destructive"
                                onClick={() => onChange(value.filter((_, i) => i !== index))}
                                disabled={disabled}
                                aria-label={`Remove "${item}"`}
                            >
                                <X />
                            </Button>
                        </li>
                    ))}
                </ol>
            )}

            {offered.length > 0 && !full && (
                <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">{suggestionsLabel}</p>
                    <div className="flex flex-wrap gap-1.5">
                        {offered.map((s) => (
                            <Button
                                key={s}
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 rounded-full px-2.5 text-xs font-normal"
                                onClick={() => add(s)}
                                disabled={disabled}
                            >
                                <Plus className="size-3" />
                                {s}
                            </Button>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex gap-2">
                <Input
                    id={id}
                    className="h-9"
                    value={draft}
                    placeholder={full ? `The list is full (${max})` : placeholder}
                    onChange={(e) => {
                        setDraft(e.target.value);
                        setError('');
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault(); // don't submit the whole form
                            add(draft);
                        }
                    }}
                    disabled={disabled || full}
                    {...aria}
                />
                <Button type="button" variant="outline" className="h-9" onClick={() => add(draft)} disabled={disabled || full || !draft.trim()}>
                    <Plus />
                    Add
                </Button>
            </div>
            {error && <p className="text-sm text-destructive dark:text-red-400">{error}</p>}
        </div>
    );
}
