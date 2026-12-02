'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown, Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * Multi-select of tag names. Typing a name that doesn't exist offers "Create …"; the tag is
 * only created on the server when the entry is saved (see useSaveCmsEntry).
 */
export default function TagPicker({ id, value = [], onChange, options = [], disabled, loading, ...aria }) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const selected = new Set(value.map((v) => v.toLowerCase()));
    const names = [...new Set([...options.map((t) => t.name), ...value])].sort((a, b) => a.localeCompare(b));
    const q = query.trim();
    const canCreate = q && !names.some((n) => n.toLowerCase() === q.toLowerCase());

    const toggle = (name) => {
        const lower = name.toLowerCase();
        onChange(selected.has(lower) ? value.filter((v) => v.toLowerCase() !== lower) : [...value, name]);
    };

    return (
        <div className="space-y-2">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        id={id}
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={open}
                        className="h-9 w-full justify-between font-normal"
                        disabled={disabled}
                        {...aria}
                    >
                        <span className="truncate text-muted-foreground">
                            {value.length ? `${value.length} selected` : loading ? 'Loading tags…' : 'Add tags'}
                        </span>
                        <ChevronsUpDown className="opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                    <Command>
                        <CommandInput placeholder="Search or create a tag…" value={query} onValueChange={setQuery} />
                        <CommandList>
                            <CommandEmpty>{loading ? 'Loading…' : 'No tags yet.'}</CommandEmpty>
                            {canCreate && (
                                <CommandGroup>
                                    <CommandItem
                                        value={`__create__${q}`}
                                        onSelect={() => {
                                            toggle(q);
                                            setQuery('');
                                        }}
                                    >
                                        <Plus />
                                        Create &ldquo;{q}&rdquo;
                                    </CommandItem>
                                </CommandGroup>
                            )}
                            {names.length > 0 && (
                                <CommandGroup heading="Tags">
                                    {names.map((name) => (
                                        <CommandItem key={name} value={name} onSelect={() => toggle(name)}>
                                            <Check className={cn(selected.has(name.toLowerCase()) ? 'opacity-100' : 'opacity-0')} />
                                            {name}
                                        </CommandItem>
                                    ))}
                                </CommandGroup>
                            )}
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>
            {value.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Selected tags">
                    {value.map((name) => (
                        <li key={name}>
                            <Badge variant="secondary" className="gap-1 pr-1">
                                {name}
                                <button
                                    type="button"
                                    className="rounded-sm p-0.5 hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                    onClick={() => toggle(name)}
                                    disabled={disabled}
                                    aria-label={`Remove tag ${name}`}
                                >
                                    <X className="size-3" />
                                </button>
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
