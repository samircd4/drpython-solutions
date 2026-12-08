'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from '@/hooks/useMe';
import { useReconnectingSocket } from '@/hooks/useReconnectingSocket';
import { getFreshAccessToken, getUserSocketUrl } from '@/lib/api';
import { appendToPages, mapPages } from '@/lib/admin-inbox';
import { markThreadRead } from '@/lib/member-chat';
import { playNotificationSound } from '@/lib/chat-messages';
import { queryKeys } from '@/lib/query-keys';

/**
 * The signed-in member's one socket, ws/me/, shared by everything on the page: the
 * dashboard's Messages tab and unread dot, and the site's chat widget. Staff and visitors
 * don't open it (the admin inbox has its own sockets until slice 7d).
 *
 * Every frame is applied to the query cache here, once: new messages land in their
 * thread's history, read receipts mark messages read, and the conversation lists (unread
 * counts, last message) are refetched. Components read presence and typing from the
 * context, and may `subscribe` to raw frames for anything else.
 *
 * Typing: the server repeats nothing itself. A typist re-sends "typing" every
 * `typing.interval` seconds, and each event carries `expires_in`; an indicator with no
 * repeat in that time goes away, so a lost "stopped" can't leave it on.
 */

const UserSocketContext = createContext(null);
const DEFAULT_TYPING = { interval: 3, ttl: 6 };

export function UserSocketProvider({ children }) {
    const { data: me } = useMe();
    const meId = me?.id ?? null;
    const enabled = Boolean(me && !me.is_staff);
    const queryClient = useQueryClient();
    const listeners = useRef(new Set());
    const typingTimers = useRef({});
    const [staffOnline, setStaffOnline] = useState(false);
    const [onlineIds, setOnlineIds] = useState(() => new Set());
    const [typing, setTyping] = useState({}); // thread id → { senderId, isStaff }
    const [typingConfig, setTypingConfig] = useState(DEFAULT_TYPING);

    useEffect(() => {
        const timers = typingTimers.current;
        return () => Object.values(timers).forEach(clearTimeout);
    }, []);

    const setThreadTyping = useCallback((threadId, value, ttlSeconds) => {
        clearTimeout(typingTimers.current[threadId]);
        if (value) {
            typingTimers.current[threadId] = setTimeout(
                () => setTyping((all) => withoutKey(all, threadId)),
                ttlSeconds * 1000,
            );
        }
        setTyping((all) => (value ? { ...all, [threadId]: value } : withoutKey(all, threadId)));
    }, []);

    const refreshLists = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: [...queryKeys.member.chat.all, 'support'] });
        queryClient.invalidateQueries({ queryKey: [...queryKeys.member.chat.all, 'threads'] });
    }, [queryClient]);

    const apply = useCallback(
        (data) => {
            switch (data.type) {
                case 'hello':
                    setStaffOnline(Boolean(data.staff_online));
                    setOnlineIds(new Set(data.online_user_ids ?? []));
                    if (data.typing) setTypingConfig({ ...DEFAULT_TYPING, ...data.typing });
                    break;
                case 'presence':
                    if (data.scope === 'support') {
                        setStaffOnline(data.status === 'online');
                    } else if (data.user_id != null) {
                        setOnlineIds((ids) => {
                            const next = new Set(ids);
                            if (data.status === 'online') next.add(data.user_id);
                            else next.delete(data.user_id);
                            return next;
                        });
                    }
                    break;
                case 'typing':
                    setThreadTyping(
                        data.thread_id,
                        data.is_typing ? { senderId: data.sender_id, isStaff: Boolean(data.is_staff) } : null,
                        data.expires_in ?? DEFAULT_TYPING.ttl,
                    );
                    break;
                case 'message': {
                    const msg = data.message;
                    queryClient.setQueryData(queryKeys.member.chat.messages(data.thread_id), (old) =>
                        appendToPages(old, msg),
                    );
                    const fromOther = msg?.sender?.id !== meId;
                    if (fromOther) {
                        setThreadTyping(data.thread_id, null, 0);
                        if (typeof document !== 'undefined' && document.hidden) playNotificationSound();
                    }
                    refreshLists();
                    break;
                }
                case 'read':
                    queryClient.setQueryData(queryKeys.member.chat.messages(data.thread_id), (old) =>
                        mapPages(old, (rows) => markThreadRead(rows, data.reader_id === meId, meId)),
                    );
                    refreshLists();
                    break;
                default:
                    break;
            }
        },
        [meId, queryClient, refreshLists, setThreadTyping],
    );

    const { status, send } = useReconnectingSocket({
        connectionKey: meId,
        enabled,
        getUrl: async () => {
            const token = await getFreshAccessToken();
            return token ? `${getUserSocketUrl()}?token=${token}` : null;
        },
        onMessage: (data) => {
            apply(data);
            listeners.current.forEach((fn) => fn(data));
        },
        // Anything may have happened while the socket was down.
        onReconnect: () => queryClient.invalidateQueries({ queryKey: queryKeys.member.chat.all }),
    });

    const subscribe = useCallback((fn) => {
        listeners.current.add(fn);
        return () => listeners.current.delete(fn);
    }, []);

    const value = useMemo(
        () => ({
            enabled,
            status: enabled ? status : 'idle',
            send,
            subscribe,
            meId,
            staffOnline,
            onlineIds,
            typing,
            typingConfig,
        }),
        [enabled, status, send, subscribe, meId, staffOnline, onlineIds, typing, typingConfig],
    );

    return <UserSocketContext.Provider value={value}>{children}</UserSocketContext.Provider>;
}

function withoutKey(obj, key) {
    if (!(key in obj)) return obj;
    const next = { ...obj };
    delete next[key];
    return next;
}

const OFF = {
    enabled: false,
    status: 'idle',
    send: () => false,
    subscribe: () => () => {},
    meId: null,
    staffOnline: false,
    onlineIds: new Set(),
    typing: {},
    typingConfig: DEFAULT_TYPING,
};

/** The shared socket's state. Outside the provider (tests, staff) it is switched off. */
export function useUserSocket() {
    return useContext(UserSocketContext) ?? OFF;
}
