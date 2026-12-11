'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FolderKanban, Globe, MessagesSquare, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatInfoPanel, { ChatInfoSlot, InfoToggleButton } from '@/components/chat/ChatInfoPanel';
import ChatMessageList from '@/components/chat/ChatMessageList';
import { ConnectionNotice, MessagesSkeleton, OlderMessages, olderFromQuery } from '@/components/chat/ChatPaneParts';
import RowActions from '@/components/admin/RowActions';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { PersonAvatar, canDelete, rowName } from '@/components/admin/inbox/ConversationRow';
import {
    useClientDraft,
    useGuestSession,
    usePeerStats,
    useSendGuestReply,
    useSendThreadMessage,
    useThreadMessages,
    useThreadSocket,
} from '@/hooks/useAdminInbox';
import { useInfoPanel, usePendingSends, useStickToBottom, useTypingSignal } from '@/hooks/useChatPane';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { displayName, flattenPages, roleTag } from '@/lib/admin-inbox';
import { api } from '@/lib/api';
import { toChatMessage, toReplyTarget } from '@/lib/chat-messages';
import { queryKeys } from '@/lib/query-keys';

const XL = '(min-width: 1280px)';

/** The thread pane depends on two sockets (its own and the watch feed): show the worse one. */
function worstStatus(...statuses) {
    if (statuses.includes('closed')) return 'closed';
    if (statuses.includes('reconnecting')) return 'reconnecting';
    return statuses[0];
}

/** The signed-in staff member, for the avatar on our own unsent messages. */
function useMePerson() {
    const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.getMe(), retry: false });
    return me.data ? { name: displayName(me.data), avatar: me.data.avatar } : { name: 'You' };
}

/** Header + scrolling body + composer, plus the info card when there is one. */
function PaneShell({
    kind,
    row,
    statusLine,
    actions,
    onBack,
    onDelete,
    query,
    messages,
    older,
    typing,
    draft = '',
    onRetry,
    onReply,
    avatarFor,
    typingPerson,
    now,
    composer,
    info,
    connection,
}) {
    const name = rowName(row, kind);
    const { ref, onScroll } = useStickToBottom(
        `${messages.at(-1)?.id}:${messages.length}:${typing}:${draft.length}`,
        row.id,
    );
    const isWide = useMediaQuery(XL);
    const panel = useInfoPanel(isWide, 'admin-chat-info-open');

    return (
        <section aria-label={`Conversation with ${name}`} className="flex min-h-0 min-w-0 flex-1">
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
                    <PersonAvatar row={row} kind={kind} online={row.is_online} />
                    <div className="min-w-0 flex-1">
                        <h2 className="truncate text-sm font-semibold text-foreground">{name}</h2>
                        <p className="truncate text-xs text-muted-foreground" aria-live="polite">
                            {statusLine}
                        </p>
                    </div>
                    {actions}
                    {info && (
                        <InfoToggleButton open={panel.open} isWide={isWide} onToggle={() => panel.setOpen(!panel.open)} />
                    )}
                    {canDelete(row, kind) && (
                        <RowActions label={`Actions for ${name}`}>
                            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(row)}>
                                <Trash2 />
                                Delete conversation
                            </DropdownMenuItem>
                        </RowActions>
                    )}
                </header>
                <ConnectionNotice status={connection} />

                <div
                    ref={ref}
                    onScroll={onScroll}
                    data-chat-scroll
                    className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background"
                >
                    <div className="px-3 py-3 md:px-4">
                        {query.isPending && query.fetchStatus !== 'idle' ? (
                            <MessagesSkeleton />
                        ) : query.isError ? (
                            <ErrorState title="Could not load messages" error={query.error} onRetry={query.refetch} />
                        ) : messages.length === 0 && !typing && !draft ? (
                            <EmptyState
                                icon={MessagesSquare}
                                title="No messages yet"
                                description={`Your first message starts the conversation with ${name}.`}
                            />
                        ) : (
                            <>
                                <OlderMessages older={older} scrollRef={ref} count={messages.length} />
                                <ChatMessageList
                                    messages={messages}
                                    isTyping={typing}
                                    onRetry={onRetry}
                                    onReply={onReply}
                                    avatarFor={avatarFor}
                                    typingPerson={typingPerson}
                                    typingLabel={`${name} is typing`}
                                    now={now}
                                />
                                <DraftPreview text={draft} name={name} />
                            </>
                        )}
                    </div>
                </div>

                {composer}
            </div>

            {info && (
                <ChatInfoSlot isWide={isWide} open={panel.open} onOpenChange={panel.setOpen} title={`About ${name}`}>
                    {info}
                </ChatInfoSlot>
            )}
        </section>
    );
}

/**
 * What the member is typing in their support thread, before they send it (phase 8b).
 * Staff only; the member is not told (owner decision).
 */
function DraftPreview({ text, name }) {
    return (
        <div aria-live="polite" aria-atomic="true" className="mt-2 flex justify-start">
            {text && (
                <div className="max-w-[75%] rounded-2xl rounded-bl-sm border border-dashed border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                    <p className="text-xs font-medium not-italic">{name} is typing…</p>
                    <p className="whitespace-pre-wrap break-words italic">{text}</p>
                </div>
            )}
        </div>
    );
}

/** A client's or seller's thread. */
function ThreadConversation({ kind, row, onBack, onDelete, now, watch }) {
    const threadId = row.chat_thread_id ?? null;
    const query = useThreadMessages(threadId);
    const { sendTyping, status: threadStatus } = useThreadSocket(threadId);
    const sendMutation = useSendThreadMessage(row);
    const { pending, run, retry } = usePendingSends(sendMutation.mutateAsync);
    const typingSignal = useTypingSignal(sendTyping);
    const stats = usePeerStats(row.id);
    const draft = useClientDraft(threadId);
    const mePerson = useMePerson();
    const [text, setText] = useState('');
    const [replyTo, setReplyTo] = useState(null);

    const name = rowName(row, kind);
    const them = { name, avatar: row.avatar };
    // One support thread serves both of a member's modes: tag each of their messages with
    // the role it was sent in, so staff know whether they're talking to a client or a seller.
    const messages = [
        ...flattenPages(query.data).map((m) => ({
            ...toChatMessage(m, !m.from_client),
            tag: m.from_client ? roleTag(m.sender_role) : '',
        })),
        ...pending,
    ];
    const avatarFor = (msg) => msg.sender ?? (msg.fromMe ? mePerson : them);

    const onSend = async ({ text: body, file }) => {
        typingSignal.stop();
        setText('');
        run({ text: body, file, replyTo });
        setReplyTo(null);
        return true;
    };

    return (
        <PaneShell
            kind={kind}
            row={row}
            onBack={onBack}
            onDelete={onDelete}
            query={query}
            messages={messages}
            older={olderFromQuery(query)}
            typing={Boolean(row.is_typing) && !draft}
            draft={draft}
            onRetry={retry}
            onReply={(msg) => setReplyTo(toReplyTarget(msg, msg.fromMe ? mePerson.name : name))}
            avatarFor={avatarFor}
            typingPerson={them}
            now={now}
            statusLine={row.is_typing ? 'Typing…' : row.is_online ? 'Online' : 'Offline'}
            connection={worstStatus(threadStatus, watch.status)}
            info={
                <ChatInfoPanel
                    variant={kind === 'sellers' ? 'seller' : 'client'}
                    person={{ name, avatar: row.avatar, subtitle: row.email, online: Boolean(row.is_online) }}
                    query={stats}
                >
                    {kind === 'clients' && (
                        <Button asChild variant="outline" className="w-full cursor-pointer">
                            <Link href={`/admin/projects?client=${encodeURIComponent(row.id)}`}>
                                <FolderKanban />
                                View projects
                            </Link>
                        </Button>
                    )}
                </ChatInfoPanel>
            }
            composer={
                <ChatComposer
                    value={text}
                    onChange={(e) => {
                        setText(e.target.value);
                        typingSignal.onInput();
                    }}
                    onSend={onSend}
                    attach="on"
                    inputId="admin-chat-input"
                    placeholder={`Message ${name}…`}
                    replyTo={replyTo}
                    onCancelReply={() => setReplyTo(null)}
                />
            }
        />
    );
}

/** A visitor's session from the public chat widget. Replies are text only, with no reply-to. */
function GuestConversation({ row, onBack, onDelete, now, watch }) {
    const sessionId = row.id;
    const query = useGuestSession(sessionId);
    const sendMutation = useSendGuestReply(sessionId);
    const { pending, run, retry } = usePendingSends(sendMutation.mutateAsync);
    const { sendGuestTyping, sendGuestRead } = watch;
    const signal = useCallback((isTyping) => sendGuestTyping(sessionId, isTyping), [sendGuestTyping, sessionId]);
    const typingSignal = useTypingSignal(signal);
    const mePerson = useMePerson();
    const [text, setText] = useState('');

    // Opening the session (and each refetch of it) tells the visitor we've read it.
    const loadedAt = query.dataUpdatedAt;
    useEffect(() => {
        if (loadedAt) sendGuestRead(sessionId);
    }, [loadedAt, sessionId, sendGuestRead]);

    const visitor = { name: rowName(row, 'visitors'), fallbackIcon: <Globe className="size-4" aria-hidden /> };
    const messages = [...(query.data?.messages ?? []).map((m) => toChatMessage(m, !m.from_guest)), ...pending];

    const onSend = async ({ text: body }) => {
        typingSignal.stop();
        setText('');
        run({ text: body });
        return true;
    };

    return (
        <PaneShell
            kind="visitors"
            row={row}
            onBack={onBack}
            onDelete={onDelete}
            query={query}
            messages={messages}
            typing={Boolean(row.is_typing)}
            onRetry={retry}
            avatarFor={(msg) => (msg.fromMe ? msg.sender ?? mePerson : visitor)}
            typingPerson={visitor}
            now={now}
            statusLine={row.is_typing ? 'Typing…' : row.is_online ? 'On the site now' : 'Left the site'}
            connection={watch.status}
            info={
                <ChatInfoPanel
                    variant="visitor"
                    person={{
                        name: visitor.name,
                        fallbackIcon: <Globe className="size-6" aria-hidden />,
                        subtitle: row.email || 'Website visitor',
                        online: Boolean(row.is_online),
                    }}
                    query={{ data: row, isPending: false, isError: false }}
                />
            }
            composer={
                <ChatComposer
                    value={text}
                    onChange={(e) => {
                        setText(e.target.value);
                        typingSignal.onInput();
                    }}
                    onSend={onSend}
                    attach="off"
                    inputId="admin-chat-input"
                    placeholder="Reply to this visitor…"
                />
            }
        />
    );
}

/** The right side of the inbox: the open conversation, or a prompt to pick one. */
export default function ConversationPane({ kind, row, loading, onBack, onDelete, now, watch }) {
    if (!row) {
        return (
            <div className="hidden min-w-0 flex-1 items-center justify-center lg:flex">
                {loading ? (
                    <Skeleton className="h-24 w-64" />
                ) : (
                    <EmptyState
                        icon={MessagesSquare}
                        title="Select a conversation"
                        description="Pick someone on the left to read their messages and reply."
                    />
                )}
            </div>
        );
    }
    // Keyed by row so switching conversations resets the composer, reply, pending sends and scroll.
    return kind === 'visitors' ? (
        <GuestConversation key={row.id} row={row} onBack={onBack} onDelete={onDelete} now={now} watch={watch} />
    ) : (
        <ThreadConversation key={row.id} kind={kind} row={row} onBack={onBack} onDelete={onDelete} now={now} watch={watch} />
    );
}
