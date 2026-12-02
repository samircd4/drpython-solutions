'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

const storageKey = (id) => `admin_project_section_${id}`;

/**
 * A card whose body folds away behind a chevron in its top-right corner.
 * The open/closed choice is remembered per section (`id`) in localStorage, across projects.
 */
export default function CollapsibleCard({ id, title, action, className, children }) {
    const [open, setOpen] = useState(() => {
        if (typeof window === 'undefined') return true;
        return window.localStorage.getItem(storageKey(id)) !== 'closed';
    });
    const toggle = (next) => {
        setOpen(next);
        window.localStorage.setItem(storageKey(id), next ? 'open' : 'closed');
    };

    return (
        <Collapsible open={open} onOpenChange={toggle} asChild>
            <Card className={cn('gap-0 py-0', className)}>
                <CardHeader className="flex flex-row items-center gap-2 px-0">
                    {/* The whole header row is the toggle, so a click anywhere on it opens or closes the card. */}
                    <CollapsibleTrigger asChild>
                        <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-6 py-5 text-left outline-none transition-colors duration-150 hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none"
                            aria-label={`${open ? 'Collapse' : 'Expand'} ${title}`}
                        >
                            <CardTitle className="text-sm">{title}</CardTitle>
                            <ChevronDown
                                className={cn(
                                    'ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                                    !open && '-rotate-90',
                                )}
                                aria-hidden
                            />
                        </button>
                    </CollapsibleTrigger>
                    {open && action && <div className="pr-6">{action}</div>}
                </CardHeader>
                <CollapsibleContent>
                    <CardContent className="pb-6">{children}</CardContent>
                </CollapsibleContent>
            </Card>
        </Collapsible>
    );
}
