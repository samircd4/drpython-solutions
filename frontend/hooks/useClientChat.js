'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getWebSocketUrl } from '@/lib/api';
import { appendToPages, mapPages, markRead, olderPageParam } from '@/lib/admin-inbox';
import { playNotificationSound } from '@/lib/chat-messages';
import { closeSocket } from '@/lib/close-socket';
import { queryKeys } from '@/lib/query-keys';

/**
 * The client/seller side of their one conversation with the team (/dashboard/comms).
 * History is paged like the admin inbox (newest page first; read it with `flattenPages`),
 * sends go over REST (text, files and replies), and the thread socket brings new messages,
 * read receipts and the team's typing and presence.
 */

export const CLIENT_PAGE_SIZE = 50;
const MAX_RECONNECTS = 5;
const TYPING_STALE_MS = 4000;

const token = () => (typeof window === 'undefined' ? null : window.localStorage.getItem('access_token'));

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
 * The thread socket. Returns `{ staffOnline, staffTyping, sendTyping }`.
 * Reconnects up to 5 times with a growing delay (2 s, 4 s … capped at 10 s).
 */
export function useClientThreadSocket(threadId) {
    const queryClient = useQueryClient();
    const wsRef = useRef(null);
    const attempts = useRef(0);
    const [retry, setRetry] = useState(0);
    const [staffOnline, setStaffOnline] = useState(false);
    const [staffTyping, setStaffTyping] = useState(false);

    useEffect(() => {
        attempts.current = 0;
    }, [threadId]);

    useEffect(() => {
        const accessToken = token();
        if (threadId == null || !accessToken) return undefined;
        const key = queryKeys.client.chat.thread;
        let reconnectTimer;
        let typingTimer;

        const ws = new WebSocket(`${getWebSocketUrl(threadId)}?token=${accessToken}`);
        wsRef.current = ws;
        const sendJson = (payload) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(payload));

        ws.onopen = () => {
            attempts.current = 0;
            sendJson({ type: 'presence', status: 'online' });
            sendJson({ type: 'read_receipt' });
        };
        ws.onmessage = (frame) => {
            let data;
            try {
                data = JSON.parse(frame.data);
            } catch {
                return;
            }
            if (data.message) {
                queryClient.setQueryData(key, (old) => appendToPages(old, data.message));
                if (!data.message.from_client) {
                    setStaffTyping(false);
                    if (document.hidden) playNotificationSound();
                    sendJson({ type: 'read_receipt' });
                }
            } else if (data.type === 'read_receipt') {
                // is_staff: the team read our messages; otherwise we read theirs.
                queryClient.setQueryData(key, (old) =>
                    mapPages(old, (rows) => markRead(rows, !data.is_staff, (m) => !m.from_client)),
                );
            } else if (data.type === 'typing' && data.is_staff) {
                setStaffTyping(Boolean(data.is_typing));
                clearTimeout(typingTimer);
                if (data.is_typing) typingTimer = setTimeout(() => setStaffTyping(false), TYPING_STALE_MS);
            } else if (data.type === 'presence' && data.is_staff) {
                setStaffOnline(data.status === 'online');
                if (data.status !== 'online') setStaffTyping(false);
            }
        };
        ws.onclose = () => {
            if (attempts.current >= MAX_RECONNECTS) return;
            const delay = Math.min(2000 * (attempts.current + 1), 10000);
            reconnectTimer = setTimeout(() => {
                attempts.current += 1;
                setRetry((n) => n + 1);
            }, delay);
        };

        return () => {
            clearTimeout(reconnectTimer);
            clearTimeout(typingTimer);
            if (ws.readyState === WebSocket.OPEN) {
                try {
                    ws.send(JSON.stringify({ type: 'presence', status: 'offline' }));
                } catch {
                    // Closing anyway.
                }
            }
            closeSocket(ws);
            if (wsRef.current === ws) wsRef.current = null;
        };
    }, [threadId, retry, queryClient]);

    const sendTyping = useCallback((isTyping) => {
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'typing', is_typing: isTyping }));
    }, []);

    return { staffOnline, staffTyping, sendTyping };
}
