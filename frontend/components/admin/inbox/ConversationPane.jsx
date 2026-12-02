'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FolderKanban, History, MessagesSquare, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatMessageList from '@/components/chat/ChatMessageList';
import RowActions from '@/components/admin/RowActions';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { PersonAvatar, canDelete, rowName } from '@/components/admin/inbox/ConversationRow';
import {
    useGuestSession,
    useSendGuestReply,
    useSendThreadMessage,
    useThreadMessages,
    useThreadSocket,
} from '@/hooks/useAdminInbox';
import { flattenPages } from '@/lib/admin-inbox';
import { sendErrorMessage, toChatMessage } from '@/lib/chat-messages';

const TYPING_IDLE_MS = 1500;

/**
 * Typing status for the other side: "true" on the first keystroke, "false" after 1.5 s idle
 * or on send. `signal(isTyping)` delivers it (thread socket or guest-watch socket).
 */
function useTypingSignal(signal) {
    const typing = useRef(false);
    const timer = useRef(null);
    const set = useCallback(
        (value) => {
            if (typing.current === value) return;
            typing.current = value;
            signal(value);
        },
        [signal],
    );
    const onInput = useCallback(() => {
        set(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => set(false), TYPING_IDLE_MS);
    }, [set]);
    const stop = useCallback(() => {
        clearTimeout(timer.current);
        set(false);
    }, [set]);
    // Leaving the conversation mid-word clears the indicator on the other side.
    useEffect(() => stop, [stop]);
    return { onInput, stop };
}

/**
 * Optimistic bubbles while a send is in flight, kept outside the query cache. A failed send
 * stays with Retry. `send(payload)` returns the mutation promise.
 */
function usePendingSends(send) {
    const [pending, setPending] = useState([]);
    const run = useCallback(
        async (payload, id = `tmp-${Date.now()}`) => {
            const bubble = {
                id,
                text: payload.text,
                fromMe: true,
                timestamp: new Date(),
                is_read: false,
                attachment: null,
                attachment_name: payload.file?.name ?? null,
                attachment_size: payload.file?.size ?? null,
                status: 'sending',
                pending: payload,
            };
            setPending((list) => [...list.filter((m) => m.id !== id), bubble]);
            try {
                await send(payload);
                setPending((list) => list.filter((m) => m.id !== id));
            } catch (err) {
                setPending((list) =>
                    list.map((m) => (m.id === id ? { ...m, status: 'failed', error: sendErrorMessage(err) } : m)),
                );
            }
        },
        [send],
    );
    const retry = useCallback((msg) => run(msg.pending, msg.id), [run]);
    return { pending, run, retry };
}

/** Keep the newest message in view: always on open, otherwise only if we were near the bottom. */
function useStickToBottom(dep, resetKey) {
    const ref = useRef(null);
    const nearBottom = useRef(true);
    const onScroll = () => {
        const el = ref.current;
        if (el) nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };
    useLayoutEffect(() => {
        nearBottom.current = true;
    }, [resetKey]);
    useLayoutEffect(() => {
        const el = ref.current;
        if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
    }, [dep, resetKey]);
    return { ref, onScroll };
}

/**
 * "Load older messages" above a paged thread. Older messages are added above what's on
 * screen, so the scroll position is restored to keep the same messages in view.
 */
function OlderMessages({ older, scrollRef, count }) {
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

function MessagesSkeleton() {
    return (
        <div className="space-y-4 py-2" aria-busy="true" aria-label="Loading messages">
            <Skeleton className="h-12 w-2/3 rounded-2xl" />
            <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
            <Skeleton className="h-16 w-3/5 rounded-2xl" />
            <Skeleton className="ml-auto h-10 w-2/5 rounded-2xl" />
        </div>
    );
}

/** Header + scrolling body + composer, shared by thread and visitor conversations. */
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
    onRetry,
    now,
    composer,
}) {
    const name = rowName(row, kind);
    const { ref, onScroll } = useStickToBottom(`${messages.length}:${typing}`, row.id);

    return (
        <section aria-label={`Conversation with ${name}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
            <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2.5 md:px-4">
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-10 lg:hidden"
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
                {canDelete(row, kind) && (
                    <RowActions label={`Actions for ${name}`}>
                        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(row)}>
                            <Trash2 />
                            Delete conversation
                        </DropdownMenuItem>
                    </RowActions>
                )}
            </header>

            <div ref={ref} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background">
                <div className="mx-auto max-w-3xl px-3 py-3 md:px-6">
                    {query.isPending && query.fetchStatus !== 'idle' ? (
                        <MessagesSkeleton />
                    ) : query.isError ? (
                        <ErrorState title="Could not load messages" error={query.error} onRetry={query.refetch} />
                    ) : messages.length === 0 && !typing ? (
                        <EmptyState
                            icon={MessagesSquare}
                            title="No messages yet"
                            description={`Your first message starts the conversation with ${name}.`}
                        />
                    ) : (
                        <>
                            <OlderMessages older={older} scrollRef={ref} count={messages.length} />
                            <ChatMessageList messages={messages} isTyping={typing} onRetry={onRetry} now={now} />
                        </>
                    )}
                </div>
            </div>

            {composer}
        </section>
    );
}

/** A client's or seller's thread. */
function ThreadConversation({ kind, row, onBack, onDelete, now }) {
    const threadId = row.chat_thread_id ?? null;
    const query = useThreadMessages(threadId);
    const { sendTyping } = useThreadSocket(threadId);
    const sendMutation = useSendThreadMessage(row);
    const { pending, run, retry } = usePendingSends(sendMutation.mutateAsync);
    const typingSignal = useTypingSignal(sendTyping);
    const [text, setText] = useState('');

    const messages = [...flattenPages(query.data).map((m) => toChatMessage(m, !m.from_client)), ...pending];
    const older = {
        hasMore: Boolean(query.hasNextPage),
        loading: query.isFetchingNextPage,
        error: query.isFetchNextPageError,
        load: () => query.fetchNextPage(),
    };

    const onSend = async ({ text: body, file }) => {
        typingSignal.stop();
        setText('');
        run({ text: body, file });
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
            older={older}
            typing={Boolean(row.is_typing)}
            onRetry={retry}
            now={now}
            statusLine={
                row.is_typing ? 'Typing…' : `${row.is_online ? 'Online' : 'Offline'}${row.email ? ` · ${row.email}` : ''}`
            }
            actions={
                kind === 'clients' ? (
                    <Button asChild variant="ghost" size="sm" className="hidden h-9 sm:inline-flex">
                        <Link href={`/admin/projects?client=${encodeURIComponent(row.id)}`}>
                            <FolderKanban />
                            Projects
                        </Link>
                    </Button>
                ) : null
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
                    placeholder={`Message ${rowName(row, kind)}…`}
                />
            }
        />
    );
}

/** A visitor's session from the public chat widget. Replies are text only. */
function GuestConversation({ row, onBack, onDelete, now, watch }) {
    const sessionId = row.id;
    const query = useGuestSession(sessionId);
    const sendMutation = useSendGuestReply(sessionId);
    const { pending, run, retry } = usePendingSends(sendMutation.mutateAsync);
    const { sendGuestTyping, sendGuestRead } = watch;
    const signal = useCallback((isTyping) => sendGuestTyping(sessionId, isTyping), [sendGuestTyping, sessionId]);
    const typingSignal = useTypingSignal(signal);
    const [text, setText] = useState('');

    // Opening the session (and each refetch of it) tells the visitor we've read it.
    const loadedAt = query.dataUpdatedAt;
    useEffect(() => {
        if (loadedAt) sendGuestRead(sessionId);
    }, [loadedAt, sessionId, sendGuestRead]);

    const messages = [...(query.data?.messages ?? []).map((m) => toChatMessage(m, !m.from_guest)), ...pending];

    const onSend = async ({ text: body }) => {
        typingSignal.stop();
        setText('');
        run({ text: body });
        return true;
    };

    const where = row.page_url ? ` · ${row.page_url}` : '';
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
            now={now}
            statusLine={row.is_typing ? 'Typing…' : `${row.is_online ? 'On the site now' : 'Left the site'}${where}`}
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
    // Keyed by row so switching conversations resets the composer, pending sends and scroll.
    return kind === 'visitors' ? (
        <GuestConversation key={row.id} row={row} onBack={onBack} onDelete={onDelete} now={now} watch={watch} />
    ) : (
        <ThreadConversation key={row.id} kind={kind} row={row} onBack={onBack} onDelete={onDelete} now={now} />
    );
}
