'use client';

import { Globe, MessageSquare, Search, SearchX, Store } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import ConversationRow from '@/components/admin/inbox/ConversationRow';
import { matchesSearch, sortByRecent } from '@/lib/admin-inbox';
import { cn } from '@/lib/utils';

const EMPTY = {
    clients: {
        icon: MessageSquare,
        title: 'No clients yet',
        description: 'Client conversations appear here once someone signs up.',
    },
    sellers: {
        icon: Store,
        title: 'No sellers yet',
        description: 'Seller conversations appear here once a seller joins.',
    },
    visitors: {
        icon: Globe,
        title: 'No visitor chats yet',
        description: 'Messages sent from the chat widget on the public site appear here.',
    },
};

function RowSkeleton() {
    return (
        <li className="flex items-center gap-3 border-b border-border px-4 py-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-5/6" />
            </div>
        </li>
    );
}

/** The left column: search plus every conversation of one kind. */
export default function ConversationList({ kind, query, search, onSearch, selectedId, onSelect, onDelete, now, className }) {
    const rows = query.data ?? [];
    const shown = sortByRecent(rows.filter((r) => matchesSearch(r, search, kind)));
    const empty = EMPTY[kind];

    return (
        <section aria-label={`${kind[0].toUpperCase()}${kind.slice(1)} conversations`} className={cn('flex min-h-0 flex-col', className)}>
            <div className="shrink-0 border-b border-border p-3">
                <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input
                        type="search"
                        value={search}
                        onChange={(e) => onSearch(e.target.value)}
                        placeholder={kind === 'visitors' ? 'Search name, email or page' : 'Search name, email or ID'}
                        aria-label={`Search ${kind}`}
                        className="h-9 pl-9"
                    />
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {query.isPending ? (
                    <ul aria-busy="true" aria-label="Loading conversations">
                        {Array.from({ length: 6 }, (_, i) => (
                            <RowSkeleton key={i} />
                        ))}
                    </ul>
                ) : query.isError ? (
                    <ErrorState className="m-3 w-auto" error={query.error} onRetry={query.refetch} />
                ) : rows.length === 0 ? (
                    <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />
                ) : shown.length === 0 ? (
                    <EmptyState icon={SearchX} title={`No matches for "${search.trim()}"`} description="Try another name or email." />
                ) : (
                    <ul>
                        {shown.map((row) => (
                            <ConversationRow
                                key={row.id}
                                row={row}
                                kind={kind}
                                now={now}
                                active={String(row.id) === String(selectedId)}
                                onSelect={onSelect}
                                onDelete={onDelete}
                            />
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
