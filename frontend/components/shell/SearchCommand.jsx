'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    CommandDialog,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import { cn } from '@/lib/utils';

/**
 * The top bar's search: a full-width button that opens a command palette of
 * pages (also on Ctrl/Cmd+K). `items` is `[{ href, label, icon }]`.
 */
export default function SearchCommand({
    items,
    label = 'Search…',
    title = 'Go to page',
    description = 'Jump to a page',
    placeholder = 'Type a page name…',
    className,
}) {
    const router = useRouter();
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key?.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                setOpen((o) => !o);
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    function go(href) {
        setOpen(false);
        router.push(href);
    }

    return (
        <>
            <Button
                type="button"
                variant="outline"
                className={cn('h-9 min-w-0 cursor-pointer justify-start gap-2 px-3 text-muted-foreground', className)}
                onClick={() => setOpen(true)}
                aria-label={`${title} (Ctrl+K)`}
            >
                <Search className="shrink-0" />
                <span className="truncate font-normal">{label}</span>
                <kbd className="ml-auto hidden rounded border border-border bg-muted px-1.5 font-mono text-xs md:inline">
                    Ctrl K
                </kbd>
            </Button>
            <CommandDialog open={open} onOpenChange={setOpen} title={title} description={description}>
                <CommandInput placeholder={placeholder} />
                <CommandList>
                    <CommandEmpty>No page found.</CommandEmpty>
                    <CommandGroup heading="Pages">
                        {items.map(({ href, label: itemLabel, icon: Icon }) => (
                            <CommandItem key={href} value={itemLabel} onSelect={() => go(href)} className="cursor-pointer">
                                {Icon && <Icon />}
                                {itemLabel}
                            </CommandItem>
                        ))}
                    </CommandGroup>
                </CommandList>
            </CommandDialog>
        </>
    );
}
