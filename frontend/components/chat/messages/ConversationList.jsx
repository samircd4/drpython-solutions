'use client';

import { MessagesSquare } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { useNow } from '@/hooks/useNow';
import { formatRowTime, initials } from '@/lib/admin-inbox';
import { getFullMediaUrl } from '@/lib/api';
import { lastMessagePreview } from '@/lib/member-chat';
import { cn } from '@/lib/utils';

/**
 * A client's conversations with sellers, or a seller's with clients: one row per person,
 * newest first, with the last message, its time, an unread count and an online dot.
 */
export default function ConversationList({ query, activeId, onSelect, isOnline, typing, emptyTitle, emptyDescription, emptyAction }) {
    const now = useNow();

    if (query.isPending) {
        return (
            <div className="space-y-1 p-2" aria-busy="true" aria-label="Loading conversations">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3 rounded-lg p-2">
                        <Skeleton className="size-10 rounded-full" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-3.5 w-1/2" />
                            <Skeleton className="h-3 w-3/4" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }
    if (query.isError) {
        return (
            <div className="p-3">
                <ErrorState title="Could not load conversations" error={query.error} onRetry={query.refetch} />
            </div>
        );
    }
    const rows = query.data ?? [];
    if (rows.length === 0) {
        return (
            <EmptyState icon={MessagesSquare} title={emptyTitle} description={emptyDescription}>
                {emptyAction}
            </EmptyState>
        );
    }

    return (
        <ul className="space-y-0.5 p-2" aria-label="Conversations">
            {rows.map((row) => {
                const active = row.id === activeId;
                const online = isOnline(row.other?.user_id);
                const name = row.other?.name || 'Unknown';
                const isTyping = Boolean(typing[row.id]);
                return (
                    <li key={row.id}>
                        <button
                            type="button"
                            onClick={() => onSelect(row)}
                            aria-current={active ? 'true' : undefined}
                            className={cn(
                                'flex w-full cursor-pointer items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                active && 'bg-accent',
                            )}
                        >
                            <span className="relative shrink-0" aria-hidden="true">
                                <Avatar className="size-10">
                                    {row.other?.avatar && <AvatarImage src={getFullMediaUrl(row.other.avatar)} alt="" />}
                                    <AvatarFallback className="text-xs font-semibold">{initials(name)}</AvatarFallback>
                                </Avatar>
                                {online && (
                                    <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-emerald-500 ring-2 ring-card" />
                                )}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="flex items-baseline justify-between gap-2">
                                    <span
                                        className={cn(
                                            'truncate text-sm text-foreground',
                                            row.unread_count ? 'font-semibold' : 'font-medium',
                                        )}
                                    >
                                        {name}
                                    </span>
                                    <span className="shrink-0 text-xs text-muted-foreground">
                                        {formatRowTime(row.last_message?.timestamp, now)}
                                    </span>
                                </span>
                                <span className="flex items-center justify-between gap-2">
                                    <span className="truncate text-xs text-muted-foreground">
                                        {isTyping ? 'Typing…' : lastMessagePreview(row.last_message)}
                                    </span>
                                    {row.unread_count > 0 && (
                                        <Badge className="h-5 min-w-5 shrink-0 justify-center rounded-full px-1.5 text-[11px]">
                                            {row.unread_count}
                                            <span className="sr-only"> unread</span>
                                        </Badge>
                                    )}
                                </span>
                                {online && <span className="sr-only">, online</span>}
                            </span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}
