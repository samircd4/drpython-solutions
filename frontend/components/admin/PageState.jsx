'use client';

import { AlertCircle, RotateCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Page title row used by every admin screen. `actions` sits on the right. */
export function PageHeader({ title, description, actions }) {
    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                <h1 className="text-xl font-semibold text-foreground">{title}</h1>
                {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}

/** A failed query, with a Retry button that refetches it. */
export function ErrorState({ title = 'Could not load this data', error, onRetry, className }) {
    return (
        <Alert variant="destructive" className={className}>
            <AlertCircle />
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
                <span>{error?.message || 'The server did not answer. Check your connection and try again.'}</span>
                {onRetry && (
                    <Button variant="outline" size="sm" onClick={() => onRetry()}>
                        <RotateCw />
                        Retry
                    </Button>
                )}
            </AlertDescription>
        </Alert>
    );
}

/** Nothing to show yet. Keep `children` for a next-step action. */
export function EmptyState({ icon: Icon, title, description, children, className }) {
    return (
        <div className={cn('flex flex-col items-center justify-center gap-2 px-4 py-10 text-center', className)}>
            {Icon && <Icon className="size-6 text-muted-foreground" aria-hidden />}
            <p className="text-sm font-medium text-foreground">{title}</p>
            {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
            {children}
        </div>
    );
}
