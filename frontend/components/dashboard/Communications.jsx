'use client';

import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatInfoPanel, { ChatInfoSlot, InfoToggleButton } from '@/components/chat/ChatInfoPanel';
import ChatMessageList from '@/components/chat/ChatMessageList';
import { ConnectionNotice, MessagesSkeleton, OlderMessages, olderFromQuery } from '@/components/chat/ChatPaneParts';
import {
    useClientThreadMessages,
    useClientThreadSocket,
    useSendClientMessage,
    useTeamStats,
} from '@/hooks/useClientChat';
import { useInfoPanel, usePendingSends, useStickToBottom, useTypingSignal } from '@/hooks/useChatPane';
import { useMe } from '@/hooks/useMe';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/hooks/useNow';
import { displayName, flattenPages } from '@/lib/admin-inbox';
import { toChatMessage, toReplyTarget } from '@/lib/chat-messages';
import { MessagesSquare } from 'lucide-react';

const XL = '(min-width: 1280px)';
const TEAM_NAME = 'Dr.Python team';
const TEAM = { name: TEAM_NAME, avatar: '/images/logo/logo.png' };

/**
 * /dashboard/comms: the client's or seller's conversation with the Dr.Python team, with the
 * same message list, composer and info card as the admin inbox.
 */
export default function Communications({ isSellerMode = false }) {
    const now = useNow();
    const me = useMe();
    const threadId = me.data?.chat_thread_id ?? null;
    const query = useClientThreadMessages(threadId);
    const { staffOnline, staffTyping, sendTyping, status: connection } = useClientThreadSocket(threadId);
    const sendMutation = useSendClientMessage();
    const { pending, run, retry } = usePendingSends(sendMutation.mutateAsync);
    const typingSignal = useTypingSignal(sendTyping);
    const stats = useTeamStats();
    const isWide = useMediaQuery(XL);
    const panel = useInfoPanel(isWide, 'dashboard-chat-info-open');
    const [text, setText] = useState('');
    const [replyTo, setReplyTo] = useState(null);

    const mePerson = me.data ? { name: displayName(me.data), avatar: me.data.avatar } : { name: 'You' };
    const messages = [...flattenPages(query.data).map((m) => toChatMessage(m, Boolean(m.from_client))), ...pending];
    const { ref, onScroll } = useStickToBottom(`${messages.at(-1)?.id}:${messages.length}:${staffTyping}`, 'comms');
    const avatarFor = (msg) => msg.sender ?? (msg.fromMe ? mePerson : TEAM);

    const onSend = async ({ text: body, file }) => {
        typingSignal.stop();
        setText('');
        run({ text: body, file, replyTo });
        setReplyTo(null);
        return true;
    };

    const status = staffTyping ? 'Typing…' : staffOnline ? 'Online' : 'Offline';

    return (
        <div className="flex h-[calc(100svh-var(--header-height)-1.5rem)] overflow-hidden rounded-xl border border-border bg-card lg:h-[calc(100svh-var(--header-height)-3rem)]">
            <section aria-label={`Conversation with ${TEAM_NAME}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2.5 md:px-4">
                    <div className="relative shrink-0" aria-hidden="true">
                        <Avatar className="size-10">
                            <AvatarImage src={TEAM.avatar} alt="" />
                            <AvatarFallback className="bg-accent text-xs font-semibold">DP</AvatarFallback>
                        </Avatar>
                        <span
                            className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-card ${
                                staffOnline ? 'bg-emerald-500' : 'bg-muted-foreground/60'
                            }`}
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h1 className="truncate text-sm font-semibold text-foreground">{TEAM_NAME}</h1>
                        <p className="truncate text-xs text-muted-foreground" aria-live="polite">
                            {status}
                        </p>
                    </div>
                    <InfoToggleButton open={panel.open} isWide={isWide} onToggle={() => panel.setOpen(!panel.open)} />
                </header>
                <ConnectionNotice status={connection} />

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
                        ) : messages.length === 0 && !staffTyping ? (
                            <EmptyState
                                icon={MessagesSquare}
                                title="No messages yet"
                                description="Ask us anything about your projects. The team usually answers within a few hours."
                            />
                        ) : (
                            <>
                                <OlderMessages older={olderFromQuery(query)} scrollRef={ref} count={messages.length} />
                                <ChatMessageList
                                    messages={messages}
                                    isTyping={staffTyping}
                                    onRetry={retry}
                                    onReply={(msg) => setReplyTo(toReplyTarget(msg, msg.fromMe ? mePerson.name : TEAM_NAME))}
                                    avatarFor={avatarFor}
                                    typingPerson={TEAM}
                                    typingLabel="The team is typing"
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
                        typingSignal.onInput();
                    }}
                    onSend={onSend}
                    attach="on"
                    inputId="dashboard-chat-input"
                    placeholder="Message the team…"
                    replyTo={replyTo}
                    onCancelReply={() => setReplyTo(null)}
                />
            </section>

            <ChatInfoSlot isWide={isWide} open={panel.open} onOpenChange={panel.setOpen} title={`About ${TEAM_NAME}`}>
                <ChatInfoPanel
                    variant="team"
                    role={isSellerMode ? 'seller' : 'client'}
                    person={{ ...TEAM, subtitle: 'Support and project team', online: staffOnline }}
                    query={stats}
                />
            </ChatInfoSlot>
        </div>
    );
}
