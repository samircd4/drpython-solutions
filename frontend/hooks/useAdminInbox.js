'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useReconnectingSocket } from '@/hooks/useReconnectingSocket';
import { api, getFreshAccessToken, getGuestWatchWebSocketUrl, getWebSocketUrl } from '@/lib/api';
import {
    appendToPages,
    applyClientEvent,
    applyGuestEvent,
    mapPages,
    markRead,
    olderPageParam,
} from '@/lib/admin-inbox';
import { appendUnique, playNotificationSound, sendErrorMessage } from '@/lib/chat-messages';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

/**
 * Data for the admin inbox (/admin/communications): client, seller and visitor conversations.
 *
 * The three lists share their cache keys with the sidebar's unread badge (useAdminUnread).
 * Live updates arrive on two sockets and are written straight into the query cache:
 * - `ws/guest-watch/` (staff only): every visitor event plus client/seller presence, typing,
 *   messages and read receipts, for all conversations at once.
 * - `ws/chat/{threadId}/` for the open client/seller thread: its messages and read receipts.
 * Members' live drafts in their support threads (`client_draft`) land in
 * `queryKeys.admin.chat.draft(threadId)`; read them with useClientDraft.
 */

const TYPING_STALE_MS = 4000;
export const DRAFT_STALE_MS = 8000;
const LIST_KEYS = [queryKeys.admin.clients, queryKeys.admin.sellers];

/** Update a cached list (stored raw: an array or a DRF page) through `fn(rows)`. */
function updateList(queryClient, key, fn) {
    queryClient.setQueryData(key, (old) => (old === undefined ? old : fn(toList(old))));
}

export function useInboxLists() {
    const clients = useQuery({ queryKey: queryKeys.admin.clients, queryFn: () => api.getAdminClients(), select: toList });
    const sellers = useQuery({ queryKey: queryKeys.admin.sellers, queryFn: () => api.getAdminSellers(), select: toList });
    const visitors = useQuery({
        queryKey: queryKeys.admin.guestSessions,
        queryFn: () => api.getGuestSessions(),
        select: toList,
    });
    return { clients, sellers, visitors };
}

export const THREAD_PAGE_SIZE = 50;

/**
 * History of one client/seller thread, a page of 50 at a time: the newest page first, then
 * older pages through `fetchNextPage()`. Read it with `flattenPages(query.data)`.
 * Loading it marks the thread read on the server.
 */
export function useThreadMessages(threadId) {
    const queryClient = useQueryClient();
    return useInfiniteQuery({
        queryKey: queryKeys.admin.chat.thread(threadId),
        queryFn: async ({ pageParam }) => {
            const page = await api.getAdminChatMessagesPage(threadId, { limit: THREAD_PAGE_SIZE, before: pageParam });
            if (pageParam == null) {
                for (const key of LIST_KEYS) {
                    updateList(queryClient, key, (rows) =>
                        rows.map((r) => (String(r.chat_thread_id) === String(threadId) ? { ...r, unread_count: 0 } : r)),
                    );
                }
            }
            return page;
        },
        initialPageParam: null,
        getNextPageParam: olderPageParam,
        enabled: threadId != null,
    });
}

/**
 * The info card's numbers for a client or seller (projects, orders, money in cents, timezone).
 * `lookup` is the row's CLT-/SLR- id; it works before the person has a thread.
 */
export function usePeerStats(lookup) {
    return useQuery({
        queryKey: queryKeys.admin.chat.peerStats(lookup),
        queryFn: () => api.getChatPeerStats(lookup),
        enabled: lookup != null,
        staleTime: 60_000,
    });
}

/**
 * What a member is writing in their support thread right now, or '' (phase 8b). Written only
 * by the watch socket; it clears after DRAFT_STALE_MS without an update, or when they send.
 */
export function useClientDraft(threadId) {
    const query = useQuery({
        queryKey: queryKeys.admin.chat.draft(threadId),
        queryFn: () => '',
        enabled: false,
        staleTime: Infinity,
    });
    return threadId == null ? '' : query.data || '';
}

/** One visitor session with its messages. */
export function useGuestSession(sessionId) {
    const queryClient = useQueryClient();
    return useQuery({
        queryKey: queryKeys.admin.chat.guest(sessionId),
        queryFn: async () => {
            const data = await api.getGuestSessionDetail(sessionId);
            updateList(queryClient, queryKeys.admin.guestSessions, (rows) =>
                rows.map((s) => (String(s.id) === String(sessionId) ? { ...s, unread_count: 0 } : s)),
            );
            return data;
        },
        enabled: sessionId != null,
    });
}

/**
 * Send to a client or seller, optionally as a reply (`replyTo.id`, a message in this thread).
 * Text and files both go over REST, which saves the message and
 * broadcasts it to the thread, so the client sees it live and the WS echo is deduped by id.
 * A row with no thread yet is addressed by username: the server starts the thread.
 */
export function useSendThreadMessage(row) {
    const queryClient = useQueryClient();
    const threadId = row?.chat_thread_id ?? null;
    return useMutation({
        mutationFn: ({ text, file, replyTo }) => {
            const target = threadId ?? row.username;
            const replyId = replyTo?.id ?? null;
            return file
                ? api.sendAdminChatMessageWithAttachment(target, text, file, replyId)
                : api.sendChatMessage(target, text, true, replyId);
        },
        onSuccess: (saved) => {
            if (threadId == null) {
                // A new thread: refetch the lists to learn its id (and open its socket).
                for (const key of LIST_KEYS) queryClient.invalidateQueries({ queryKey: key });
                return;
            }
            queryClient.setQueryData(queryKeys.admin.chat.thread(threadId), (old) => appendToPages(old, saved));
        },
    });
}

/** Reply to a visitor (text only: the guest reply endpoint takes no files). */
export function useSendGuestReply(sessionId) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ text }) => api.sendGuestReply(sessionId, text),
        onSuccess: (saved) => {
            queryClient.setQueryData(queryKeys.admin.chat.guest(sessionId), (old) =>
                old ? { ...old, messages: appendUnique(old.messages, saved) } : old,
            );
            updateList(queryClient, queryKeys.admin.guestSessions, (rows) =>
                rows.map((s) => (String(s.id) === String(sessionId) ? { ...s, last_message: saved } : s)),
            );
        },
    });
}

/**
 * Delete a conversation. A client or seller thread is deleted by its numeric thread id (the
 * row itself stays: the person still exists). A visitor session is removed from the list.
 */
export function useDeleteConversation() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ kind, row }) =>
            kind === 'visitors' ? api.deleteGuestSession(row.id) : api.deleteAdminChatThread(row.chat_thread_id),
        onSuccess: (_, { kind, row }) => {
            if (kind === 'visitors') {
                updateList(queryClient, queryKeys.admin.guestSessions, (rows) =>
                    rows.filter((s) => String(s.id) !== String(row.id)),
                );
                queryClient.removeQueries({ queryKey: queryKeys.admin.chat.guest(row.id) });
            } else {
                const key = kind === 'sellers' ? queryKeys.admin.sellers : queryKeys.admin.clients;
                updateList(queryClient, key, (rows) =>
                    rows.map((r) =>
                        r.id === row.id
                            ? { ...r, chat_thread_id: null, last_message: null, unread_count: 0, is_typing: false }
                            : r,
                    ),
                );
                queryClient.removeQueries({ queryKey: queryKeys.admin.chat.thread(row.chat_thread_id) });
            }
            toast.success('Conversation deleted');
        },
        onError: (err) => toast.error(sendErrorMessage(err)),
    });
}

/**
 * The staff watch socket. `active` is the open conversation:
 * `{ kind: 'thread', userId, threadId }`, `{ kind: 'guest', id }` or null.
 * Returns `sendGuestTyping(sessionId, isTyping)`, `sendGuestRead(sessionId)` and the socket `status`.
 * After a reconnect the lists and the open conversation are refetched, since events were missed.
 */
export function useInboxWatchSocket({ enabled, active }) {
    const queryClient = useQueryClient();
    const activeRef = useRef(active);
    const typingTimers = useRef(new Map());
    const draftTimers = useRef(new Map());

    useEffect(() => {
        activeRef.current = active;
    }, [active]);

    // Typing indicators that are still waiting for their "false" are dropped on unmount.
    useEffect(() => {
        const timers = typingTimers.current;
        const drafts = draftTimers.current;
        return () => {
            for (const t of timers.values()) clearTimeout(t);
            for (const t of drafts.values()) clearTimeout(t);
            timers.clear();
            drafts.clear();
        };
    }, []);

    const handleFrame = (data, send) => {
        const timers = typingTimers.current;
        // A typing "true" that never gets its "false" (tab closed mid-word) clears itself.
        const expireTyping = (key, clearEvent, apply) => {
            clearTimeout(timers.get(key));
            timers.set(
                key,
                setTimeout(() => {
                    timers.delete(key);
                    apply(clearEvent);
                }, TYPING_STALE_MS),
            );
        };
        const applyClient = (event) => {
            const a = activeRef.current;
            const activeUserId = a?.kind === 'thread' ? a.userId : null;
            for (const key of LIST_KEYS) updateList(queryClient, key, (rows) => applyClientEvent(rows, event, activeUserId));
        };
        const applyGuest = (event) => {
            const a = activeRef.current;
            const activeId = a?.kind === 'guest' ? a.id : null;
            updateList(queryClient, queryKeys.admin.guestSessions, (rows) => applyGuestEvent(rows, event, activeId));
        };
        const setDraft = (threadId, text) => {
            const drafts = draftTimers.current;
            clearTimeout(drafts.get(threadId));
            drafts.delete(threadId);
            queryClient.setQueryData(queryKeys.admin.chat.draft(threadId), text);
            if (text) {
                drafts.set(
                    threadId,
                    setTimeout(() => setDraft(threadId, ''), DRAFT_STALE_MS),
                );
            }
        };
        const a = activeRef.current;

        switch (data.type) {
            // ── Clients and sellers ─────────────────────────────────────────────
            case 'client_presence':
            case 'client_read_receipt':
                applyClient(data);
                break;
            case 'client_typing':
                applyClient(data);
                if (data.is_typing) {
                    expireTyping(`c:${data.client_id}`, { ...data, is_typing: false }, applyClient);
                }
                break;
            case 'client_draft':
                setDraft(data.thread_id, typeof data.text === 'string' ? data.text : '');
                break;
            case 'client_message': {
                const m = data.message || {};
                const isActive = a?.kind === 'thread' && a.userId === data.client_id;
                if (m.from_client && (!isActive || document.hidden)) playNotificationSound();
                clearTimeout(timers.get(`c:${data.client_id}`));
                applyClient(data);
                // Keep a cached history current; a thread we don't know yet means a refetch.
                const rows = LIST_KEYS.flatMap((key) => toList(queryClient.getQueryData(key)));
                const row = rows.find((r) => r.user_id === data.client_id);
                if (row?.chat_thread_id && m.from_client) setDraft(row.chat_thread_id, '');
                if (row?.chat_thread_id) {
                    queryClient.setQueryData(queryKeys.admin.chat.thread(row.chat_thread_id), (old) =>
                        appendToPages(old, m),
                    );
                } else {
                    for (const key of LIST_KEYS) queryClient.invalidateQueries({ queryKey: key });
                }
                break;
            }

            // ── Client↔seller conversations with an open support request ───────
            case 'direct_message':
                queryClient.setQueryData(queryKeys.admin.chat.directThread(data.thread_id), (old) =>
                    appendToPages(old, data.message),
                );
                queryClient.invalidateQueries({ queryKey: queryKeys.admin.chat.direct, exact: true });
                if (!(a?.kind === 'direct' && String(a.id) === String(data.thread_id)) || document.hidden) {
                    if (data.message?.sender_role !== 'staff') playNotificationSound();
                }
                break;
            case 'direct_support':
                queryClient.invalidateQueries({ queryKey: queryKeys.admin.chat.direct, exact: true });
                queryClient.invalidateQueries({ queryKey: queryKeys.admin.chat.directThread(data.thread_id) });
                if (data.support?.status === 'pending') playNotificationSound();
                break;

            // ── Visitors ────────────────────────────────────────────────────────
            case 'identify':
                applyGuest(data);
                break;
            case 'presence':
            case 'read_receipt':
                applyGuest(data);
                if (data.type === 'read_receipt' && data.from_guest) {
                    // The visitor read our replies.
                    queryClient.setQueryData(queryKeys.admin.chat.guest(data.session_id), (old) =>
                        old ? { ...old, messages: markRead(old.messages, false, (m) => m.from_guest) } : old,
                    );
                }
                break;
            case 'typing':
                applyGuest(data);
                if (data.is_typing) {
                    expireTyping(`g:${data.session_id}`, { ...data, is_typing: false }, applyGuest);
                }
                break;
            case 'new_message': {
                const m = data.message || {};
                const isActive = a?.kind === 'guest' && String(a.id) === String(data.session_id);
                if (m.from_guest && (!isActive || document.hidden)) playNotificationSound();
                clearTimeout(timers.get(`g:${data.session_id}`));
                applyGuest(data);
                queryClient.setQueryData(queryKeys.admin.chat.guest(data.session_id), (old) =>
                    old ? { ...old, messages: appendUnique(old.messages, m) } : old,
                );
                if (isActive && m.from_guest) {
                    // We're looking at it: mark it read (socket first, REST if it's down).
                    const sent = send({ type: 'read_receipt', session_id: data.session_id });
                    if (!sent) api.markGuestSessionRead(data.session_id).catch(() => {});
                }
                break;
            }
            default:
                break;
        }
    };

    const { status, send } = useReconnectingSocket({
        connectionKey: 'guest-watch',
        enabled: Boolean(enabled),
        getUrl: async () => {
            const accessToken = await getFreshAccessToken();
            return accessToken ? `${getGuestWatchWebSocketUrl()}?token=${accessToken}` : null;
        },
        onMessage: handleFrame,
        onReconnect: () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.admin.guestSessions });
            for (const key of LIST_KEYS) queryClient.invalidateQueries({ queryKey: key });
            const a = activeRef.current;
            if (a?.kind === 'guest') queryClient.invalidateQueries({ queryKey: queryKeys.admin.chat.guest(a.id) });
        },
    });

    const sendGuestTyping = useCallback(
        (sessionId, isTyping) => send({ type: 'typing', session_id: sessionId, is_typing: isTyping }),
        [send],
    );
    const sendGuestRead = useCallback(
        (sessionId) => {
            if (!send({ type: 'read_receipt', session_id: sessionId })) {
                api.markGuestSessionRead(sessionId).catch(() => {});
            }
        },
        [send],
    );

    return { sendGuestTyping, sendGuestRead, status };
}

/**
 * The open client/seller thread's socket: new messages, read receipts, and our typing status.
 * Reconnects through `useReconnectingSocket`; after a reconnect the history is refetched.
 * Returns `{ sendTyping, status }`.
 */
export function useThreadSocket(threadId) {
    const queryClient = useQueryClient();
    const key = queryKeys.admin.chat.thread(threadId);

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
                if (data.message.from_client) sendNow({ type: 'read_receipt' });
            } else if (data.type === 'read_receipt') {
                // is_staff: we read the client's messages; otherwise the client read ours.
                queryClient.setQueryData(key, (old) =>
                    mapPages(old, (rows) => markRead(rows, Boolean(data.is_staff), (m) => m.from_client)),
                );
            }
        },
        onReconnect: () => queryClient.invalidateQueries({ queryKey: key }),
    });

    const sendTyping = useCallback((isTyping) => send({ type: 'typing', is_typing: isTyping }), [send]);

    return { sendTyping, status };
}

/**
 * Staff actions on a client↔seller conversation whose client or seller asked for support:
 * join it, write in it (only while joined) and mark it resolved. Each refreshes the list,
 * which carries the `support` block; a sent message is added to the cached history.
 */
export function useDirectSupportActions(threadId) {
    const queryClient = useQueryClient();
    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: queryKeys.admin.chat.direct, exact: true });
        queryClient.invalidateQueries({ queryKey: queryKeys.admin.chat.directThread(threadId) });
    };
    const join = useMutation({ mutationFn: () => api.joinAdminDirectConversation(threadId), onSettled: refresh });
    const resolve = useMutation({ mutationFn: () => api.resolveAdminDirectConversation(threadId), onSettled: refresh });
    const send = useMutation({
        mutationFn: ({ text, file, replyTo }) =>
            api.sendAdminDirectMessage(threadId, { text, file, replyTo: replyTo?.id ?? null }),
        onSuccess: (message) =>
            queryClient.setQueryData(queryKeys.admin.chat.directThread(threadId), (old) => appendToPages(old, message)),
    });
    return { join, resolve, send };
}

/** Client↔seller conversations that have messages. Staff read them, and write only after joining one. */
export function useDirectConversations() {
    return useQuery({
        queryKey: queryKeys.admin.chat.direct,
        queryFn: () => api.getAdminDirectConversations(),
        select: toList,
    });
}

/**
 * History of one client↔seller conversation, 50 at a time, newest page first; read it with
 * `flattenPages(query.data)`. Reading marks nothing: staff aren't a party to it. While a
 * support request is open the inbox socket brings new messages live (`direct_message`);
 * otherwise the history refetches when the window regains focus.
 */
export function useDirectMessages(threadId) {
    return useInfiniteQuery({
        queryKey: queryKeys.admin.chat.directThread(threadId),
        queryFn: ({ pageParam }) =>
            api.getAdminDirectMessagesPage(threadId, { limit: THREAD_PAGE_SIZE, before: pageParam }),
        initialPageParam: null,
        getNextPageParam: olderPageParam,
        enabled: threadId != null,
    });
}
