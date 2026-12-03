'use client';

import { useLayoutEffect, useRef } from 'react';
import { History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * "Load older messages" above a paged thread. Older messages are added above what's on
 * screen, so the scroll position is restored to keep the same messages in view.
 * `older`: `{ hasMore, loading, error, load }`.
 */
export function OlderMessages({ older, scrollRef, count }) {
    const restoreFrom = useRef(null);
    useLayoutEffect(() => {
        const el = scrollRef.current;
        if (el && restoreFrom.current != null) {
            el.scrollTop = el.scrollHeight - restoreFrom.current;
            restoreFrom.current = null;
        }
    }, [count, scrollRef]);

    if (!older?.hasMore) return null;
    const load = () => {
        const el = scrollRef.current;
        if (el) restoreFrom.current = el.scrollHeight - el.scrollTop;
        older.load();
    };
    return (
        <div className="flex flex-col items-center gap-1 pb-2">
            <Button
                type="button"
                variant="ghost"
                size="sm"
                className="cursor-pointer text-muted-foreground"
                onClick={load}
                disabled={older.loading}
            >
                <History />
                {older.loading ? 'Loading older messages…' : 'Load older messages'}
            </Button>
            {older.error && (
                <p className="text-xs text-destructive" role="alert">
                    Couldn&apos;t load older messages. Try again.
                </p>
            )}
        </div>
    );
}

export function MessagesSkeleton() {
    return (
        <div className="space-y-4 py-2" aria-busy="true" aria-label="Loading messages">
            <Skeleton className="h-12 w-2/3 rounded-2xl" />
            <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
            <Skeleton className="h-16 w-3/5 rounded-2xl" />
            <Skeleton className="ml-auto h-10 w-2/5 rounded-2xl" />
        </div>
    );
}

/** Older pages of a `useInfiniteQuery` thread, in the shape `OlderMessages` takes. */
export function olderFromQuery(query) {
    return {
        hasMore: Boolean(query.hasNextPage),
        loading: query.isFetchingNextPage,
        error: query.isFetchNextPageError,
        load: () => query.fetchNextPage(),
    };
}
