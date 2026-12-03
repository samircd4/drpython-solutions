'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useReconnectingSocket } from '@/hooks/useReconnectingSocket';
import { api, getFreshAccessToken, getWebSocketUrl } from '@/lib/api';
import { appendToPages, mapPages, markRead, olderPageParam } from '@/lib/admin-inbox';
import { playNotificationSound } from '@/lib/chat-messages';
import { queryKeys } from '@/lib/query-keys';

/**
 * The client/seller side of their one conversation with the team (/dashboard/comms).
 * History is paged like the admin inbox (newest page first; read it with `flattenPages`),
 * sends go over REST (text, files and replies), and the thread socket brings new messages,
 * read receipts and the team's typing and presence.
 */

export const CLIENT_PAGE_SIZE = 50;
const TYPING_STALE_MS = 4000;

/**
 * The caller's thread history. Loading it creates the thread if needed and marks the team's
 * messages read. `knownThreadId` is null until the thread exists: after the first load the
 * current user is refetched so the socket learns the new id.
 */
export function useClientThreadMessages(knownThreadId) {
    const queryClient = useQueryClient();
    return useInfiniteQuery({
        queryKey: queryKeys.client.chat.thread,
        queryFn: async ({ pageParam }) => {
            const page = await api.getClientChatMessagesPage({ limit: CLIENT_PAGE_SIZE, before: pageParam });
            if (knownThreadId == null) queryClient.invalidateQueries({ queryKey: queryKeys.me });
            return page;
        },
        initialPageParam: null,
        getNextPageParam: olderPageParam,
    });
}

/** The caller's totals with us and the team's timezone, for the info card. */
export function useTeamStats() {
    return useQuery({
        queryKey: queryKeys.client.chat.teamStats,
        queryFn: () => api.getChatTeamStats(),
        staleTime: 60_000,
    });
}

/** Send `{ text, file?, replyTo? }` to the team. The saved message is added to the history. */
export function useSendClientMessage() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ text, file, replyTo }) => {
            const replyId = replyTo?.id ?? null;
            return file
                ? api.sendChatMessageWithAttachment(text, file, replyId)
                : api.sendChatMessage(null, text, false, replyId);
        },
        onSuccess: (saved) => {
            queryClient.setQueryData(queryKeys.client.chat.thread, (old) => appendToPages(old, saved));
        },
    });
}

/**
 * The thread socket. Returns `{ staffOnline, staffTyping, sendTyping, status }`.
 * Reconnects through `useReconnectingSocket`; after a reconnect the history is refetched,
 * since messages may have arrived while it was down.
 */
export function useClientThreadSocket(threadId) {
    const queryClient = useQueryClient();
    const typingTimer = useRef(null);
    const [staffOnline, setStaffOnline] = useState(false);
    const [staffTyping, setStaffTyping] = useState(false);
    const key = queryKeys.client.chat.thread;

    useEffect(() => () => clearTimeout(typingTimer.current), []);

    const { status, send } = useReconnectingSocket({
        connectionKey: threadId,
        enabled: threadId != null,
        getUrl: async () => {
            const accessToken = await getFreshAccessToken();
            return accessToken ? `${getWebSocketUrl(threadId)}?token=${accessToken}` : null;
        },
        onOpen: (sendNow) => {
            sendNow({ type: 'presence', status: 'online' });
            sendNow({ type: 'read_receipt' });
        },
        onMessage: (data, sendNow) => {
            if (data.message) {
                queryClient.setQueryData(key, (old) => appendToPages(old, data.message));
                if (!data.message.from_client) {
                    setStaffTyping(false);
                    if (document.hidden) playNotificationSound();
                    sendNow({ type: 'read_receipt' });
                }
            } else if (data.type === 'read_receipt') {
                // is_staff: the team read our messages; otherwise we read theirs.
                queryClient.setQueryData(key, (old) =>
                    mapPages(old, (rows) => markRead(rows, !data.is_staff, (m) => !m.from_client)),
                );
            } else if (data.type === 'typing' && data.is_staff) {
                setStaffTyping(Boolean(data.is_typing));
                clearTimeout(typingTimer.current);
                if (data.is_typing) typingTimer.current = setTimeout(() => setStaffTyping(false), TYPING_STALE_MS);
            } else if (data.type === 'presence' && data.is_staff) {
                setStaffOnline(data.status === 'online');
                if (data.status !== 'online') setStaffTyping(false);
            }
        },
        onReconnect: () => queryClient.invalidateQueries({ queryKey: key }),
    });

    const sendTyping = useCallback((isTyping) => send({ type: 'typing', is_typing: isTyping }), [send]);

    return { staffOnline, staffTyping, sendTyping, status };
}
