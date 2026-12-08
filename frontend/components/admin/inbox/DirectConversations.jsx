'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowLeftRight, Lock, MessagesSquare, Search, SearchX } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import ChatInfoPanel, { ChatInfoSlot, InfoToggleButton } from '@/components/chat/ChatInfoPanel';
import ChatMessageList from '@/components/chat/ChatMessageList';
import { MessagesSkeleton, OlderMessages, olderFromQuery } from '@/components/chat/ChatPaneParts';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { useDirectMessages, usePeerStats } from '@/hooks/useAdminInbox';
import { useInfoPanel, useStickToBottom } from '@/hooks/useChatPane';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { directName, flattenPages, formatRowTime, initials, matchesSearch, roleTag, sortByRecent } from '@/lib/admin-inbox';
import { getFullMediaUrl } from '@/lib/api';
import { toChatMessage } from '@/lib/chat-messages';
import { cn } from '@/lib/utils';

/**
 * The inbox's "Direct" tab: conversations between a client and a seller. Staff read them
 * (disputes) but never write in them, so there is no composer, no unread count and no
 * delete. The client's messages sit on the left and the seller's on the right.
 */

const XL = '(min-width: 1280px)';

function PartyAvatar({ person, className }) {
    return (
        <Avatar className={cn('size-8 ring-2 ring-background', className)}>
            {person?.avatar && <AvatarImage src={getFullMediaUrl(person.avatar)} alt="" />}
            <AvatarFallback className="bg-muted text-[10px] font-semibold text-foreground">
                {initials(person?.name)}
            </AvatarFallback>
        </Avatar>
    );
}

/** Client and seller avatars, overlapped. Decorative: the names sit beside them. */
function PairAvatar({ row }) {
    return (
        <div className="flex shrink-0 -space-x-2" aria-hidden>
            <PartyAvatar person={row.client} />
            <PartyAvatar person={row.seller} />
        </div>
    );
}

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

function DirectRow({ row, active, now, onSelect }) {
    const last = row.last_message;
    const who = roleTag(last?.sender_role);
    const time = formatRowTime(last?.timestamp, now);
    return (
        <li className={cn('relative flex items-center border-b border-border', active && 'bg-accent')}>
            {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" aria-hidden />}
            <button
                type="button"
                onClick={() => onSelect(row)}
                aria-current={active ? 'true' : undefined}
                className={cn(
                    'flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pr-3 pl-4 text-left transition-colors duration-150',
                    'hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
                )}
            >
                <PairAvatar row={row} />
                <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-foreground">{directName(row)}</span>
                        {time && <span className="shrink-0 text-xs text-muted-foreground">{time}</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {who && <span className="font-medium text-foreground">{who}: </span>}
                        {last?.text || 'Sent an attachment'}
                    </span>
                </span>
            </button>
        </li>
    );
}

/** The left column of the Direct tab. */
export function DirectList({ query, search, onSearch, selectedId, onSelect, now, className }) {
    const rows = query.data ?? [];
    const shown = sortByRecent(rows.filter((r) => matchesSearch(r, search, 'direct')));

    return (
        <section aria-label="Client and seller conversations" className={cn('flex min-h-0 flex-col', className)}>
            <div className="shrink-0 space-y-2 border-b border-border p-3">
                <div className="relative">
                    <Search
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden
                    />
                    <Input
                        type="search"
                        value={search}
                        onChange={(e) => onSearch(e.target.value)}
                        placeholder="Search client or seller"
                        aria-label="Search client and seller conversations"
                        className="h-9 pl-9"
                    />
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Lock className="size-3.5 shrink-0" aria-hidden />
                    Read-only. For disputes; staff can&apos;t write here.
                </p>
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
                    <EmptyState
                        icon={ArrowLeftRight}
                        title="No client–seller conversations yet"
                        description="When a client messages a seller, the conversation appears here."
                    />
                ) : shown.length === 0 ? (
                    <EmptyState
                        icon={SearchX}
                        title={`No matches for "${search.trim()}"`}
                        description="Try another name, email or ID."
                    />
                ) : (
                    <ul>
                        {shown.map((row) => (
                            <DirectRow
                                key={row.id}
                                row={row}
                                now={now}
                                active={String(row.id) === String(selectedId)}
                                onSelect={onSelect}
                            />
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}

/** One side of the conversation in the info panel, with a link to their support chat. */
function PartyCard({ person, role }) {
    const tab = role === 'seller' ? 'sellers' : 'clients';
    const stats = usePeerStats(person.profile_id ?? null);
    return (
        <ChatInfoPanel
            variant={role}
            person={{ name: person.name, avatar: person.avatar, subtitle: person.email }}
            query={person.profile_id ? stats : { data: null, isPending: false, isError: false }}
        >
            {person.profile_id && (
                <Button asChild variant="outline" className="w-full cursor-pointer">
                    <Link href={`/admin/communications?tab=${tab}&id=${encodeURIComponent(person.profile_id)}`}>
                        <MessagesSquare />
                        Support chat with this {role}
                    </Link>
                </Button>
            )}
        </ChatInfoPanel>
    );
}

/** The open client↔seller conversation, read-only. */
function DirectConversation({ row, onBack, now }) {
    const query = useDirectMessages(row.id);
    const isWide = useMediaQuery(XL);
    const panel = useInfoPanel(isWide, 'admin-chat-info-open');
    const name = directName(row);

    // The seller's messages sit on the right, the client's on the left. Both sides show
    // whether the other party has read them (useful in a dispute), not only the right side.
    const messages = flattenPages(query.data).map((m) => ({
        ...toChatMessage(m, m.sender_role === 'seller'),
        tag: roleTag(m.sender_role),
        showStatus: true,
    }));
    const { ref, onScroll } = useStickToBottom(`${messages.at(-1)?.id}:${messages.length}`, row.id);
    const people = { client: row.client, seller: row.seller };
    const avatarFor = (msg) => msg.sender ?? people[msg.fromMe ? 'seller' : 'client'];

    return (
        <section aria-label={`Conversation between ${row.client?.name} and ${row.seller?.name}`} className="flex min-h-0 min-w-0 flex-1">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2.5 md:px-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="size-10 cursor-pointer lg:hidden"
                        onClick={onBack}
                        aria-label="Back to conversations"
                    >
                        <ArrowLeft />
                    </Button>
                    <PairAvatar row={row} />
                    <div className="min-w-0 flex-1">
                        <h2 className="truncate text-sm font-semibold text-foreground">{name}</h2>
                        <p className="truncate text-xs text-muted-foreground">
                            {row.message_count === 1 ? '1 message' : `${row.message_count} messages`} · Client left,
                            seller right
                        </p>
                    </div>
                    <InfoToggleButton open={panel.open} isWide={isWide} onToggle={() => panel.setOpen(!panel.open)} />
                </header>

                <div
                    ref={ref}
                    onScroll={onScroll}
                    data-chat-scroll
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background"
                >
                    <div className="px-3 py-3 md:px-4">
                        {query.isPending ? (
                            <MessagesSkeleton />
                        ) : query.isError ? (
                            <ErrorState title="Could not load messages" error={query.error} onRetry={query.refetch} />
                        ) : messages.length === 0 ? (
                            <EmptyState icon={MessagesSquare} title="No messages" description="This conversation is empty." />
                        ) : (
                            <>
                                <OlderMessages older={olderFromQuery(query)} scrollRef={ref} count={messages.length} />
                                <ChatMessageList messages={messages} avatarFor={avatarFor} now={now} />
                            </>
                        )}
                    </div>
                </div>

                <div
                    role="note"
                    className="flex shrink-0 items-start gap-2 border-t border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground"
                >
                    <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <p>
                        Read-only. Staff can read conversations between a client and a seller to settle disputes, but
                        can&apos;t write in them. Opening it doesn&apos;t mark anything read.
                    </p>
                </div>
            </div>

            <ChatInfoSlot isWide={isWide} open={panel.open} onOpenChange={panel.setOpen} title={`About ${name}`}>
                <div className="divide-y divide-border">
                    <PartyCard person={row.client} role="client" />
                    <PartyCard person={row.seller} role="seller" />
                </div>
            </ChatInfoSlot>
        </section>
    );
}

/** The right side of the Direct tab. */
export function DirectPane({ row, loading, onBack, now }) {
    if (!row) {
        return (
            <div className="hidden min-w-0 flex-1 items-center justify-center lg:flex">
                {loading ? (
                    <Skeleton className="h-24 w-64" />
                ) : (
                    <EmptyState
                        icon={ArrowLeftRight}
                        title="Select a conversation"
                        description="Pick a client and seller on the left to read their messages."
                    />
                )}
            </div>
        );
    }
    return <DirectConversation key={row.id} row={row} onBack={onBack} now={now} />;
}
