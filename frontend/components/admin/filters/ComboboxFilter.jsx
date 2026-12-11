'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * Searchable single-value filter (shadcn Popover + Command), used wherever a table filters by
 * seller or client. `label` is plural ("Sellers"): the trigger reads "All sellers" when empty.
 * `options`: [{ value, label, hint? }]; values are strings. `onChange('')` clears the filter.
 */
export default function ComboboxFilter({ label, value, onChange, options = [], isLoading = false, className }) {
    const [open, setOpen] = useState(false);
    const selected = options.find((o) => o.value === value);
    const noun = label.toLowerCase();
    const pick = (next) => {
        onChange(next);
        setOpen(false);
    };

    return (
        <div className={cn('relative flex w-full items-center sm:w-48', className)}>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={open}
                        aria-label={selected ? `${label}: ${selected.label}` : `Filter by ${noun}`}
                        className={cn('h-9 w-full cursor-pointer justify-between gap-2 font-normal', value && 'pr-9')}
                    >
                        <span className={cn('truncate', !selected && 'text-muted-foreground')}>
                            {selected ? selected.label : value ? `${label}: ${value}` : `All ${noun}`}
                        </span>
                        {!value && <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-72 p-0" align="start">
                    <Command>
                        <CommandInput placeholder={`Search ${noun}…`} />
                        <CommandList>
                            <CommandEmpty>{isLoading ? 'Loading…' : `No ${noun} found.`}</CommandEmpty>
                            <CommandGroup>
                                <CommandItem value={`__all__ all ${noun}`} onSelect={() => pick('')} className="cursor-pointer">
                                    <Check className={cn('size-4', value ? 'opacity-0' : 'opacity-100')} aria-hidden />
                                    All {noun}
                                </CommandItem>
                                {options.map((o) => (
                                    <CommandItem
                                        key={o.value}
                                        // cmdk matches on this text: label, hint and the raw value (an ID or username).
                                        value={`${o.label} ${o.hint ?? ''} ${o.value}`}
                                        onSelect={() => pick(o.value)}
                                        className="cursor-pointer"
                                    >
                                        <Check className={cn('size-4', o.value === value ? 'opacity-100' : 'opacity-0')} aria-hidden />
                                        <span className="min-w-0 flex-1 truncate">{o.label}</span>
                                        {o.hint && <span className="shrink-0 font-mono text-xs text-muted-foreground">{o.hint}</span>}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>
            {value && (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0.5 size-8 cursor-pointer text-muted-foreground"
                    onClick={() => onChange('')}
                    aria-label={`Clear ${noun} filter`}
                >
                    <X className="size-4" aria-hidden />
                </Button>
            )}
        </div>
    );
}
