'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowLeftRight, CheckCircle2, LifeBuoy, Loader2, Lock, MessagesSquare, Search, SearchX } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import ChatInfoPanel, { ChatInfoSlot, InfoToggleButton } from '@/components/chat/ChatInfoPanel';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatMessageList from '@/components/chat/ChatMessageList';
import { MessagesSkeleton, OlderMessages, olderFromQuery } from '@/components/chat/ChatPaneParts';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { useDirectMessages, useDirectSupportActions, usePeerStats } from '@/hooks/useAdminInbox';
import { useInfoPanel, usePendingSends, useStickToBottom } from '@/hooks/useChatPane';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
    directName,
    displayName,
    flattenPages,
    formatRowTime,
    initials,
    matchesSearch,
    roleTag,
    sortByRecent,
} from '@/lib/admin-inbox';
import { api, getFullMediaUrl } from '@/lib/api';
import { sendErrorMessage, toChatMessage, toReplyTarget } from '@/lib/chat-messages';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

/**
 * The inbox's "Direct" tab: conversations between a client and a seller. Staff read them
 * (disputes). When the client or the seller asks Dr Python Support to join, the row shows
 * "Needs support"; staff join, write as Dr Python Support, and mark it resolved, which makes
 * the conversation read-only for them again. There is no unread count and no delete.
 * The client's messages sit on the left; the seller's and Dr Python Support's on the right.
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
                    <SupportBadge support={row.support} className="mt-1" />
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {who && <span className="font-medium text-foreground">{who}: </span>}
                        {last?.text || 'Sent an attachment'}
                    </span>
                </span>
            </button>
        </li>
    );
}

/** "Needs support" (waiting for staff to join) or "Support joined", or nothing. */
function SupportBadge({ support, className }) {
    if (support?.status === 'pending') {
        return (
            <Badge variant="destructive" className={cn('h-5 gap-1 px-1.5 text-[11px]', className)}>
                <LifeBuoy aria-hidden />
                Needs support
            </Badge>
        );
    }
    if (support?.status === 'joined') {
        return (
            <Badge variant="secondary" className={cn('h-5 gap-1 px-1.5 text-[11px]', className)}>
                <LifeBuoy aria-hidden />
                Support joined
            </Badge>
        );
    }
    return null;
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
                    Read-only, unless the client or seller asks support to join.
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

/** The signed-in staff member, for the avatar on our own unsent messages. */
function useMePerson() {
    const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.getMe(), retry: false });
    return me.data ? { name: displayName(me.data), avatar: me.data.avatar } : { name: 'You' };
}

const WHO = { client: 'The client', seller: 'The seller' };

/** A pending request: who asked and why, with Join and Dismiss. */
function SupportRequestBanner({ support, onJoin, joining, onDismiss }) {
    return (
        <Alert className="m-3 w-auto border-destructive/40 md:mx-4">
            <LifeBuoy />
            <AlertTitle>{WHO[support.requested_by_role] ?? 'Someone'} asked Dr Python Support to join</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
                {support.reason ? (
                    <p className="whitespace-pre-wrap text-foreground">&ldquo;{support.reason}&rdquo;</p>
                ) : (
                    <p>No reason given.</p>
                )}
                <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="cursor-pointer" onClick={onJoin} disabled={joining}>
                        {joining && <Loader2 className="animate-spin" />}
                        Join conversation
                    </Button>
                    <Button size="sm" variant="outline" className="cursor-pointer" onClick={onDismiss} disabled={joining}>
                        Dismiss
                    </Button>
                </div>
            </AlertDescription>
        </Alert>
    );
}

/** The open client↔seller conversation. */
function DirectConversation({ row, onBack, now }) {
    const query = useDirectMessages(row.id);
    const isWide = useMediaQuery(XL);
    const panel = useInfoPanel(isWide, 'admin-chat-info-open');
    const name = directName(row);
    const support = row.support ?? null;
    const joined = support?.status === 'joined';
    const { join, resolve, send } = useDirectSupportActions(row.id);
    const { pending, run, retry } = usePendingSends(send.mutateAsync);
    const mePerson = useMePerson();
    const [text, setText] = useState('');
    const [replyTo, setReplyTo] = useState(null);
    const [confirmResolve, setConfirmResolve] = useState(false);

    // The seller's and Dr Python Support's messages sit on the right, the client's on the left.
    // Both sides show whether the other party has read them (useful in a dispute).
    const messages = [
        ...flattenPages(query.data).map((m) => ({
            ...toChatMessage(m, m.sender_role === 'seller' || m.sender_role === 'staff'),
            tag: roleTag(m.sender_role),
            showStatus: true,
        })),
        ...pending.map((m) => ({ ...m, tag: roleTag('staff') })),
    ];
    const { ref, onScroll } = useStickToBottom(`${messages.at(-1)?.id}:${messages.length}`, row.id);
    const people = { client: row.client, seller: row.seller };
    const avatarFor = (msg) => msg.sender ?? (msg.status ? mePerson : people[msg.fromMe ? 'seller' : 'client']);

    const onJoin = () =>
        join.mutate(undefined, {
            onSuccess: () => toast.success('You joined the conversation. Both people can see your messages.'),
            onError: (err) => toast.error(sendErrorMessage(err)),
        });
    const onResolve = () =>
        resolve.mutate(undefined, {
            onSuccess: () => {
                setConfirmResolve(false);
                toast.success(joined ? 'Marked as resolved. The conversation is read-only again.' : 'Request dismissed.');
            },
            onError: (err) => {
                setConfirmResolve(false);
                toast.error(sendErrorMessage(err));
            },
        });
    const onSend = async ({ text: body, file }) => {
        setText('');
        run({ text: body, file, replyTo });
        setReplyTo(null);
        return true;
    };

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
                        <h2 className="flex items-center gap-2 truncate text-sm font-semibold text-foreground">
                            <span className="truncate">{name}</span>
                            <SupportBadge support={support} />
                        </h2>
                        <p className="truncate text-xs text-muted-foreground">
                            {row.message_count === 1 ? '1 message' : `${row.message_count} messages`} · Client left,
                            seller right
                        </p>
                    </div>
                    {joined && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="cursor-pointer"
                            aria-label="Mark resolved"
                            onClick={() => setConfirmResolve(true)}
                        >
                            <CheckCircle2 aria-hidden />
                            <span className="hidden sm:inline">Mark resolved</span>
                        </Button>
                    )}
                    <InfoToggleButton open={panel.open} isWide={isWide} onToggle={() => panel.setOpen(!panel.open)} />
                </header>

                {support?.status === 'pending' && (
                    <SupportRequestBanner
                        support={support}
                        onJoin={onJoin}
                        joining={join.isPending}
                        onDismiss={() => setConfirmResolve(true)}
                    />
                )}

                <div
                    ref={ref}
                    onScroll={onScroll}
                    data-chat-scroll
                    className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background"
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
                                <ChatMessageList
                                    messages={messages}
                                    avatarFor={avatarFor}
                                    onRetry={joined ? retry : undefined}
                                    onReply={
                                        joined
                                            ? (msg) => setReplyTo(toReplyTarget(msg, msg.sender?.name || name))
                                            : undefined
                                    }
                                    systemAsNotice
                                    now={now}
                                />
                            </>
                        )}
                    </div>
                </div>

                {joined ? (
                    <ChatComposer
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onSend={onSend}
                        attach="on"
                        inputId="admin-direct-chat-input"
                        placeholder="Message both as Dr Python Support…"
                        replyTo={replyTo}
                        onCancelReply={() => setReplyTo(null)}
                    />
                ) : (
                    <div
                        role="note"
                        className="flex shrink-0 items-start gap-2 border-t border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground"
                    >
                        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                        <p>
                            Read-only. Staff can read conversations between a client and a seller to settle disputes,
                            and write in one only after its client or seller asks support to join. Opening it
                            doesn&apos;t mark anything read.
                        </p>
                    </div>
                )}
            </div>

            <ChatInfoSlot isWide={isWide} open={panel.open} onOpenChange={panel.setOpen} title={`About ${name}`}>
                <div className="divide-y divide-border">
                    <PartyCard person={row.client} role="client" />
                    <PartyCard person={row.seller} role="seller" />
                </div>
            </ChatInfoSlot>

            <ConfirmDialog
                open={confirmResolve}
                onOpenChange={setConfirmResolve}
                title={joined ? 'Mark this as resolved?' : 'Dismiss this request?'}
                description={
                    joined
                        ? 'You leave the conversation: it becomes read-only for staff again. Your messages stay, and both people see that support left.'
                        : 'Support won’t join. Both people see that the request was closed, and either can ask again.'
                }
                confirmLabel={joined ? 'Mark resolved' : 'Dismiss request'}
                destructive={false}
                pending={resolve.isPending}
                onConfirm={onResolve}
            />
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
