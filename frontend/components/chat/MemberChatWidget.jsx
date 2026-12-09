'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatMessageList from '@/components/chat/ChatMessageList';
import ChatWidgetFrame, { WIDGET_INPUT_ID, WidgetIntro } from '@/components/chat/ChatWidgetFrame';
import { useUserSocket } from '@/components/chat/UserSocketProvider';
import {
    useChatSupport,
    useDraftStream,
    useMarkChatRead,
    useSendChat,
    useThreadMessages,
    useTypingHeartbeat,
} from '@/hooks/useMemberChat';
import { usePendingSends } from '@/hooks/useChatPane';
import { flattenPages } from '@/lib/admin-inbox';
import { playNotificationSound, toChatMessage } from '@/lib/chat-messages';
import { isMine } from '@/lib/member-chat';

/**
 * The site's chat widget for a signed-in client or seller: their support thread with the
 * team, in the mode they last used. It shares the page's one socket (UserSocketProvider)
 * with everything else, so it gets a fresh token on every reconnect and stops when the
 * session ends, instead of opening its own socket with a stored token.
 */
export default function MemberChatWidget({ me }) {
    const mode = me.active_role === 'seller' ? 'seller' : 'client';
    const [isOpen, setIsOpen] = useState(false);
    const [input, setInput] = useState('');
    const scrollRef = useRef(null);
    const socket = useUserSocket();
    const { subscribe } = socket;
    const support = useChatSupport(mode);
    const threadId = support.data?.thread_id ?? null;
    const query = useThreadMessages(mode, threadId);
    const sendMutation = useSendChat(mode);
    const typing = useTypingHeartbeat(threadId);
    useDraftStream(threadId, input, true);
    useMarkChatRead(mode, threadId, query, { active: isOpen });

    const send = useCallback(
        (payload) => sendMutation.mutateAsync({ ...payload, target: threadId != null ? { threadId } : { support: true } }),
        [sendMutation, threadId],
    );
    const { pending, run, retry } = usePendingSends(send);

    // A reply while the widget is closed (and the tab visible) still chimes; hidden tabs
    // already chime in the provider.
    const openRef = useRef(isOpen);
    useEffect(() => {
        openRef.current = isOpen;
    }, [isOpen]);
    useEffect(
        () =>
            subscribe((data) => {
                if (data.type !== 'message' || data.thread_id !== threadId) return;
                if (!isMine(data.message, me.id) && !openRef.current && !document.hidden) playNotificationSound();
            }),
        [subscribe, threadId, me.id],
    );

    const messages = [
        ...flattenPages(query.data).map((m) => toChatMessage(m, isMine(m, me.id))),
        ...pending,
    ];
    const typer = threadId != null ? socket.typing[threadId] : null;
    const teamTyping = Boolean(typer && typer.isStaff);

    // Keep the newest message in view.
    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }, [messages.length, teamTyping, isOpen]);

    const status = teamTyping
        ? 'typing'
        : socket.staffOnline
          ? 'online'
          : socket.status === 'open'
            ? 'away'
            : 'connecting';

    const onSend = async ({ text, file }) => {
        if (!text && !file) return false;
        typing.stop();
        setInput('');
        run({ text, file });
        return true;
    };

    return (
        <ChatWidgetFrame
            isOpen={isOpen}
            onOpenChange={setIsOpen}
            status={status}
            unreadCount={isOpen ? 0 : support.data?.unread_count || 0}
            scrollRef={scrollRef}
            body={(now) =>
                messages.length === 0 && !teamTyping ? (
                    <WidgetIntro />
                ) : (
                    <ChatMessageList messages={messages} isTyping={teamTyping} onRetry={retry} now={now} />
                )
            }
            footer={
                <ChatComposer
                    value={input}
                    onChange={(e) => {
                        setInput(e.target.value);
                        typing.onInput();
                    }}
                    onSend={onSend}
                    inputId={WIDGET_INPUT_ID}
                    attach="on"
                />
            }
        />
    );
}
