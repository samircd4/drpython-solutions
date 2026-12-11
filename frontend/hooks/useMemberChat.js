'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUserSocket } from '@/components/chat/UserSocketProvider';
import { api } from '@/lib/api';
import { appendToPages, flattenPages, mapPages, olderPageParam } from '@/lib/admin-inbox';
import { markThreadRead, totalUnread, unreadIncoming } from '@/lib/member-chat';
import { queryKeys } from '@/lib/query-keys';

/**
 * Client and seller conversations over TanStack Query. `mode` is the dashboard mode
 * ('client' or 'seller'). Live updates come from the shared socket (UserSocketProvider),
 * which writes new messages and read receipts into these caches.
 */

export const MEMBER_PAGE_SIZE = 50;

/** The support thread's summary: { thread_id, unread_count, last_message, staff_online }. */
export function useChatSupport(mode, { enabled = true } = {}) {
    return useQuery({
        queryKey: queryKeys.member.chat.support(mode),
        queryFn: () => api.getMemberChatSupport(mode),
        enabled,
    });
}

/** Direct conversations on this side that have messages, newest first. */
export function useChatThreads(mode, { enabled = true } = {}) {
    return useQuery({
        queryKey: queryKeys.member.chat.threads(mode),
        queryFn: () => api.getMemberChatThreads(mode),
        enabled,
    });
}

/** Unread messages in this mode (support + conversations), for the sidebar dot. */
export function useChatUnread(mode, { enabled = true } = {}) {
    const support = useChatSupport(mode, { enabled });
    const threads = useChatThreads(mode, { enabled });
    return totalUnread(support.data, threads.data);
}

/** A thread's history, newest page first (read it with `flattenPages`). Marks nothing read. */
export function useThreadMessages(mode, threadId) {
    return useInfiniteQuery({
        queryKey: queryKeys.member.chat.messages(threadId),
        queryFn: ({ pageParam }) =>
            api.getMemberChatMessagesPage(mode, threadId, { limit: MEMBER_PAGE_SIZE, before: pageParam }),
        initialPageParam: null,
        getNextPageParam: olderPageParam,
        enabled: threadId != null,
    });
}

/** A seller the client wants to message (by SLR- id or slug): { seller, thread_id }. */
export function useChatSeller(ref) {
    return useQuery({
        queryKey: queryKeys.member.chat.seller(ref),
        queryFn: () => api.getChatSeller(ref),
        enabled: Boolean(ref),
        retry: false,
    });
}

/**
 * Send `{ target, text, file?, replyTo? }`. `target` is `{ threadId }` for an existing thread,
 * `{ support: true }` for the team (the thread is created with the first message) or
 * `{ sellerRef }` to start or continue a conversation with a seller. Resolves to
 * `{ threadId, message }`; the message is added to that thread's history.
 */
export function useSendChat(mode) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ target, text, file, replyTo }) => {
            const message = { text, file, replyTo: replyTo?.id ?? null };
            if (target.threadId != null) {
                return { threadId: target.threadId, message: await api.sendMemberChatMessage(mode, target.threadId, message) };
            }
            const res = target.support
                ? await api.sendMemberSupportMessage(mode, message)
                : await api.sendChatSellerMessage(target.sellerRef, message);
            return { threadId: res.thread_id, message: res.message };
        },
        onSuccess: ({ threadId, message }, { target }) => {
            const key = queryKeys.member.chat.messages(threadId);
            if (queryClient.getQueryData(key)) {
                queryClient.setQueryData(key, (old) => appendToPages(old, message));
            }
            if (target.threadId == null) {
                // A new thread: the summary and list now know its id.
                if (target.sellerRef) queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.seller(target.sellerRef) });
            }
            queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.support(mode) });
            queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.threads(mode) });
        },
    });
}

/**
 * Ask Dr Python Support to join a client↔seller conversation (`{ threadId, reason }`), or
 * withdraw your own pending request (`useCancelChatSupport`). The system notice each posts
 * arrives over the socket; the conversation list (which carries `support`) is refetched.
 */
export function useRequestChatSupport(mode) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ threadId, reason }) => api.requestChatSupport(mode, threadId, reason),
        onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.threads(mode) }),
    });
}

export function useCancelChatSupport(mode) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ threadId }) => api.cancelChatSupport(mode, threadId),
        onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.threads(mode) }),
    });
}

/**
 * Mark a conversation read while it is on screen: when it opens, and whenever a message from
 * the other side arrives while the tab is visible. Over the socket when it's open, else REST.
 */
export function useMarkChatRead(mode, threadId, query, { active = true } = {}) {
    const queryClient = useQueryClient();
    const { status, send, meId } = useUserSocket();
    const unread = unreadIncoming(flattenPages(query.data), meId);
    const sentFor = useRef(null);

    const markRead = useCallback(() => {
        if (threadId == null) return;
        // The socket's "read" frame comes back to every tab, which updates the caches.
        if (status === 'open' && send({ type: 'read', thread_id: threadId })) return;
        api.markMemberChatRead(mode, threadId)
            .then(() => {
                queryClient.setQueryData(queryKeys.member.chat.messages(threadId), (old) =>
                    mapPages(old, (rows) => markThreadRead(rows, true, meId)),
                );
                queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.support(mode) });
                queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.threads(mode) });
            })
            .catch(() => {});
    }, [mode, threadId, status, send, queryClient, meId]);

    useEffect(() => {
        if (!active || threadId == null || unread === 0) return undefined;
        const signature = `${threadId}:${unread}`;
        const run = () => {
            if (document.visibilityState !== 'visible' || sentFor.current === signature) return;
            sentFor.current = signature;
            markRead();
        };
        run();
        document.addEventListener('visibilitychange', run);
        return () => document.removeEventListener('visibilitychange', run);
    }, [active, threadId, unread, markRead]);
}

/**
 * The typing heartbeat for one thread. `onInput()` on every keystroke: the first sends
 * "typing", then it is repeated every `typing.interval` seconds while keys keep coming, and
 * "stopped" is sent once they stop for that long. `stop()` on send or when leaving.
 */
export function useTypingHeartbeat(threadId) {
    const { send, typingConfig } = useUserSocket();
    const intervalMs = (typingConfig?.interval ?? 3) * 1000;
    const state = useRef({ typing: false, lastInput: 0, timer: null });

    const signal = useCallback(
        (isTyping) => {
            if (threadId != null) send({ type: 'typing', thread_id: threadId, is_typing: isTyping });
        },
        [send, threadId],
    );

    const stop = useCallback(() => {
        const s = state.current;
        clearInterval(s.timer);
        s.timer = null;
        if (s.typing) {
            s.typing = false;
            signal(false);
        }
    }, [signal]);

    const onInput = useCallback(() => {
        const s = state.current;
        s.lastInput = Date.now();
        if (s.typing) return;
        s.typing = true;
        signal(true);
        s.timer = setInterval(() => {
            if (Date.now() - s.lastInput < intervalMs) signal(true);
            else stop();
        }, intervalMs);
    }, [intervalMs, signal, stop]);

    // Switching threads or leaving stops it for the old thread.
    useEffect(() => stop, [stop]);
    return { onInput, stop };
}

export const DRAFT_THROTTLE_MS = 600;
export const DRAFT_MAX_CHARS = 2000;

/**
 * Live draft for the support thread: what the member is writing, sent to the team as they
 * type (`{"type": "draft"}` on ws/me/), at most once every DRAFT_THROTTLE_MS. An empty text
 * goes out at once, so sending or clearing the box clears it for staff, and leaving the
 * thread (or unmounting) clears it too. The server accepts it only in the member's own
 * support thread. Pass `enabled: false` anywhere else.
 */
export function useDraftStream(threadId, text, enabled = true) {
    const { send } = useUserSocket();
    const state = useRef({ last: '', at: 0, timer: null });
    const on = enabled && threadId != null;

    const push = useCallback(
        (value) => {
            const s = state.current;
            clearTimeout(s.timer);
            s.timer = null;
            if (value === s.last) return;
            s.at = Date.now();
            s.last = value;
            send({ type: 'draft', thread_id: threadId, text: value });
        },
        [send, threadId],
    );

    useEffect(() => {
        if (!on) return;
        const s = state.current;
        const value = text.trim() ? text.slice(0, DRAFT_MAX_CHARS) : '';
        if (!value) {
            push('');
            return;
        }
        const wait = DRAFT_THROTTLE_MS - (Date.now() - s.at);
        clearTimeout(s.timer);
        if (wait <= 0) push(value);
        else s.timer = setTimeout(() => push(value), wait);
    }, [on, text, push]);

    // Leaving the thread or the page clears the draft the team sees.
    useEffect(() => {
        if (!on) return undefined;
        const s = state.current;
        return () => {
            clearTimeout(s.timer);
            s.timer = null;
            if (s.last) push('');
            s.at = 0; // the next thread's first keystroke goes out at once
        };
    }, [on, push]);
}

/** The member's totals with us and the team's timezone, for the support info card. */
export function useTeamStats() {
    return useQuery({
        queryKey: queryKeys.client.chat.teamStats,
        queryFn: () => api.getChatTeamStats(),
        staleTime: 60_000,
    });
}

/** The other side of a direct conversation and the orders between you (`mode` is the dashboard mode). */
export function useChatPeer(mode, threadId) {
    return useQuery({
        queryKey: queryKeys.member.chat.peer(mode, threadId),
        queryFn: () => api.getChatPeer(mode, threadId),
        enabled: threadId != null,
        staleTime: 60_000,
    });
}