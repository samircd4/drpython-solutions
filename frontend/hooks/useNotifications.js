'use client';

import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';

const POLL_MS = 60_000;

/** The dashboard role ('buyer' | 'seller') → its API audience and query keys. */
function audienceOf(role) {
    const audience = role === 'seller' ? 'seller' : 'client';
    return { audience, keys: queryKeys[audience] };
}

/**
 * Unread count for the bell, polled every minute while the tab is visible. When it goes up, the
 * open list and this role's projects and billing are refetched, since a notice usually means one
 * of them changed (an invoice was sent, a project moved).
 */
export function useUnreadNotifications(role, { enabled = true } = {}) {
    const { audience, keys } = audienceOf(role);
    const qc = useQueryClient();
    const query = useQuery({
        queryKey: keys.notificationsUnread,
        // `request` resolves to undefined after a 401 sign-out; TanStack rejects undefined data.
        queryFn: async () => (await api.getUnreadNotificationCount(audience)) ?? { unread: 0 },
        select: (data) => data?.unread ?? 0,
        enabled,
        refetchInterval: POLL_MS,
        refetchOnWindowFocus: true,
    });

    const previous = useRef(null);
    const unread = query.data ?? 0;
    useEffect(() => {
        if (query.data === undefined) return;
        if (previous.current !== null && query.data > previous.current) {
            qc.invalidateQueries({ queryKey: keys.notifications, exact: true });
            qc.invalidateQueries({ queryKey: keys.projects });
            if (audience === 'client') qc.invalidateQueries({ queryKey: ['client', 'billing'] });
        }
        previous.current = query.data;
    }, [query.data, qc, keys, audience]);

    return { ...query, unread };
}

/** The newest 20 notices. Loaded when the menu opens (`enabled`). */
export function useNotificationList(role, { enabled = true } = {}) {
    const { audience, keys } = audienceOf(role);
    const query = useQuery({
        queryKey: keys.notifications,
        queryFn: async () => (await api.getNotifications(audience)) ?? [],
        select: toList,
        enabled,
    });
    return { ...query, notifications: query.data ?? [] };
}

/** Mark one notice read. Updates the list and count in place, rolled back on error. */
export function useMarkNotificationRead(role) {
    const { audience, keys } = audienceOf(role);
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.markNotificationRead(audience, id),
        onMutate: async (id) => {
            await qc.cancelQueries({ queryKey: keys.notifications });
            const list = qc.getQueryData(keys.notifications);
            const count = qc.getQueryData(keys.notificationsUnread);
            const target = toList(list).find((n) => n.id === id);
            if (target && !target.is_read) {
                qc.setQueryData(keys.notifications, (old) => markInPage(old, (n) => n.id === id));
                qc.setQueryData(keys.notificationsUnread, (old) => ({ unread: Math.max(0, (old?.unread ?? 1) - 1) }));
            }
            return { list, count };
        },
        onError: (_err, _id, ctx) => {
            qc.setQueryData(keys.notifications, ctx?.list);
            qc.setQueryData(keys.notificationsUnread, ctx?.count);
        },
        onSettled: () => qc.invalidateQueries({ queryKey: keys.notificationsUnread }),
    });
}

/** Mark every notice of this role read. */
export function useMarkAllNotificationsRead(role) {
    const { audience, keys } = audienceOf(role);
    const qc = useQueryClient();
    return useMutation({
        mutationFn: () => api.markAllNotificationsRead(audience),
        onSuccess: () => {
            qc.setQueryData(keys.notifications, (old) => markInPage(old, () => true));
            qc.setQueryData(keys.notificationsUnread, { unread: 0 });
        },
    });
}

/** Mark matching notices read in a cached response (a DRF page or a plain list). */
function markInPage(data, match) {
    if (!data) return data;
    const now = new Date().toISOString();
    const mark = (n) => (match(n) && !n.is_read ? { ...n, is_read: true, read_at: now } : n);
    if (Array.isArray(data)) return data.map(mark);
    return { ...data, results: (data.results ?? []).map(mark) };
}
