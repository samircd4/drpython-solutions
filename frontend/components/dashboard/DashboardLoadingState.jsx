'use client';

import { Loader2 } from 'lucide-react';

/** Page-level loading state. The dashboard layout already renders the header and sidebar. */
export default function DashboardLoadingState({ message = 'Loading…' }) {
    return (
        <div className="flex flex-1 items-center justify-center py-24 text-muted-foreground" aria-busy="true">
            <Loader2 className="size-8 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
            <span className="sr-only">{message}</span>
        </div>
    );
}
