'use client';

import { useState } from 'react';
import { ArrowLeft, MessagesSquare } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatMessageList from '@/components/chat/ChatMessageList';
import { ConnectionNotice, MessagesSkeleton, OlderMessages, olderFromQuery } from '@/components/chat/ChatPaneParts';
import { useUserSocket } from '@/components/chat/UserSocketProvider';
import {
    useDraftStream,
    useMarkChatRead,
    useSendChat,
    useThreadMessages,
    useTypingHeartbeat,
} from '@/hooks/useMemberChat';
import { usePendingSends, useStickToBottom } from '@/hooks/useChatPane';
import { useNow } from '@/hooks/useNow';
import { flattenPages, initials } from '@/lib/admin-inbox';
import { getFullMediaUrl } from '@/lib/api';
import { toChatMessage, toReplyTarget } from '@/lib/chat-messages';
import { isMine } from '@/lib/member-chat';
import { cn } from '@/lib/utils';

const SUPPORT_TAG = 'Dr Python Support';

/**
 * One open conversation of a client or seller: header, history (paged), typing, composer.
 * Used for the support thread and for client↔seller conversations.
 *
 * - `threadId` is null for a conversation that doesn't exist yet (the team before the first
 *   message, or a seller the client is about to write to); `target` says where the first
 *   message goes (see useSendChat) and `onThreadCreated(id)` gets the new thread's id.
 * - `person` is the other side: `{ name, avatar, online, statusText? }`.
 * - `notice` sits under the header (the "may be reviewed" line); `headerActions` and
 *   `children` (an info column) are optional.
 * - `direct` marks a client↔seller conversation: system notices (support requested, joined…)
 *   show as centred lines and Dr Python Support's messages carry a tag.
 * - `streamDraft` (the support thread only) sends the unsent text to the team as it is typed.
 */
export default function ConversationPane({
    mode,
    threadId,
    target,
    person,
    me,
    typingLabel,
    emptyTitle = 'No messages yet',
    emptyDescription,
    placeholder = 'Write a message…',
    notice,
    headerActions,
    onBack,
    onThreadCreated,
    inputId = 'dashboard-chat-input',
    direct = false,
    streamDraft = false,
    children,
}) {
    const now = useNow();
    const socket = useUserSocket();
    const meId = me?.id ?? socket.meId;
    const query = useThreadMessages(mode, threadId);
    const sendMutation = useSendChat(mode);
    const typing = useTypingHeartbeat(threadId);
    const [text, setText] = useState('');
    const [replyTo, setReplyTo] = useState(null);
    useDraftStream(threadId, text, streamDraft);

    const send = async (payload) => {
        const res = await sendMutation.mutateAsync({ ...payload, target: threadId != null ? { threadId } : target });
        if (threadId == null && res.threadId != null) onThreadCreated?.(res.threadId);
        return res;
    };
    const { pending, run, retry } = usePendingSends(send);
    useMarkChatRead(mode, threadId, query);

    const typer = threadId != null ? socket.typing[threadId] : null;
    const otherTyping = Boolean(typer && typer.senderId !== meId);
    const mePerson = { name: me?.name || 'You', avatar: me?.avatar ?? null };
    const loaded = threadId == null ? [] : flattenPages(query.data);
    const messages = [
        ...loaded.map((m) => ({
            ...toChatMessage(m, isMine(m, meId)),
            tag: direct && m.sender_role === 'staff' ? SUPPORT_TAG : undefined,
        })),
        ...pending,
    ];
    const { ref, onScroll } = useStickToBottom(
        `${messages.at(-1)?.id}:${messages.length}:${otherTyping}`,
        `conversation-${threadId ?? 'new'}`,
    );
    const avatarFor = (msg) => (msg.fromMe ? msg.sender ?? mePerson : msg.sender ?? person);

    const onSend = async ({ text: body, file }) => {
        typing.stop();
        setText('');
        run({ text: body, file, replyTo });
        setReplyTo(null);
        return true;
    };

    const status = otherTyping ? 'Typing…' : person.statusText ?? (person.online ? 'Online' : 'Offline');
    const loading = threadId != null && query.isPending;

    return (
        <div className="flex min-h-0 min-w-0 flex-1">
            <section aria-label={`Conversation with ${person.name}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2.5 md:px-4">
                    {onBack && (
                        <Button
                            variant="ghost"
                            size="icon"
                            className="-ml-1 shrink-0 lg:hidden"
                            onClick={onBack}
                            aria-label="Back to conversations"
                        >
                            <ArrowLeft aria-hidden="true" />
                        </Button>
                    )}
                    <div className="relative shrink-0" aria-hidden="true">
                        <Avatar className="size-10">
                            {person.avatar && <AvatarImage src={getFullMediaUrl(person.avatar)} alt="" />}
                            <AvatarFallback className="bg-accent text-xs font-semibold">{initials(person.name)}</AvatarFallback>
                        </Avatar>
                        <span
                            className={cn(
                                'absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-card',
                                person.online ? 'bg-emerald-500' : 'bg-muted-foreground/60',
                            )}
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h2 className="truncate text-sm font-semibold text-foreground">{person.name}</h2>
                        <p className="truncate text-xs text-muted-foreground" aria-live="polite">
                            {status}
                        </p>
                    </div>
                    {headerActions}
                </header>
                {notice}
                <ConnectionNotice status={socket.status} />

                <div
                    ref={ref}
                    onScroll={onScroll}
                    data-chat-scroll
                    className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background"
                >
                    <div className="px-3 py-3 md:px-4">
                        {loading ? (
                            <MessagesSkeleton />
                        ) : query.isError ? (
                            <ErrorState title="Could not load messages" error={query.error} onRetry={query.refetch} />
                        ) : messages.length === 0 && !otherTyping ? (
                            <EmptyState icon={MessagesSquare} title={emptyTitle} description={emptyDescription} />
                        ) : (
                            <>
                                {threadId != null && (
                                    <OlderMessages older={olderFromQuery(query)} scrollRef={ref} count={messages.length} />
                                )}
                                <ChatMessageList
                                    messages={messages}
                                    isTyping={otherTyping}
                                    onRetry={retry}
                                    onReply={(msg) => setReplyTo(toReplyTarget(msg, msg.fromMe ? mePerson.name : person.name))}
                                    avatarFor={avatarFor}
                                    typingPerson={person}
                                    typingLabel={typingLabel ?? `${person.name} is typing`}
                                    systemAsNotice={direct}
                                    now={now}
                                />
                            </>
                        )}
                    </div>
                </div>

                <ChatComposer
                    value={text}
                    onChange={(e) => {
                        setText(e.target.value);
                        typing.onInput();
                    }}
                    onSend={onSend}
                    attach="on"
                    inputId={inputId}
                    placeholder={placeholder}
                    replyTo={replyTo}
                    onCancelReply={() => setReplyTo(null)}
                />
            </section>
            {children}
        </div>
    );
}
