'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getGuestWatchWebSocketUrl } from '@/lib/api';
import { countSupportPending } from '@/lib/admin-inbox';
import { queryKeys } from '@/lib/query-keys';
import { toList } from '@/lib/to-list';
import { closeSocket } from '@/lib/close-socket';

const POLL_MS = 30_000;

// "Seen" counts for leads and reviews are per browser, as before (localStorage).
export const SEEN_KEYS = {
    leads: 'admin_seen_lead_count',
    reviews: 'admin_seen_review_count',
};

function readSeen(key) {
    try {
        return parseInt(window.localStorage.getItem(key) || '0', 10) || 0;
    } catch {
        return 0;
    }
}

function writeSeen(key, count) {
    try {
        window.localStorage.setItem(key, String(count));
    } catch {
        // Storage can be unavailable (private mode); the badge just stays on.
    }
}

const sumUnread = (rows) => rows.reduce((sum, r) => sum + (r.unread_count || 0), 0);

/**
 * Unread counts for the admin sidebar and notifications menu:
 * new leads and reviews since this browser last opened those pages, unread client +
 * visitor messages, and client↔seller conversations waiting for support to join.
 * Visiting a page clears its count.
 */
export function useAdminUnread({ enabled = true } = {}) {
    const pathname = usePathname();
    const queryClient = useQueryClient();

    const onLeads = pathname === '/admin/leads';
    const onReviews = pathname === '/admin/reviews';
    const onComms = pathname === '/admin/communications';
    // The inbox keeps these lists live itself (useAdminInbox); refetching there would race it.
    const onCommsRef = useRef(onComms);
    useEffect(() => {
        onCommsRef.current = onComms;
    }, [onComms]);

    const leads = useQuery({
        queryKey: queryKeys.admin.leads,
        queryFn: () => api.getAdminLeads(),
        select: toList,
        refetchInterval: POLL_MS,
        enabled,
    });
    const reviews = useQuery({
        queryKey: queryKeys.admin.reviews,
        queryFn: () => api.getAdminReviews(),
        select: toList,
        refetchInterval: POLL_MS,
        enabled,
    });
    const clients = useQuery({
        queryKey: queryKeys.admin.clients,
        queryFn: () => api.getAdminClients(),
        select: toList,
        enabled,
    });
    const guests = useQuery({
        queryKey: queryKeys.admin.guestSessions,
        queryFn: () => api.getGuestSessions(),
        select: toList,
        enabled,
    });
    // Client↔seller conversations whose client or seller asked support to join.
    const direct = useQuery({
        queryKey: queryKeys.admin.chat.direct,
        queryFn: () => api.getAdminDirectConversations(),
        select: toList,
        refetchInterval: POLL_MS,
        enabled,
    });

    const leadCount = leads.data?.length;
    const reviewCount = reviews.data?.length;

    // Opening the page marks everything on it as seen.
    useEffect(() => {
        if (onLeads && leadCount != null) writeSeen(SEEN_KEYS.leads, leadCount);
    }, [onLeads, leadCount]);
    useEffect(() => {
        if (onReviews && reviewCount != null) writeSeen(SEEN_KEYS.reviews, reviewCount);
    }, [onReviews, reviewCount]);

    // Live: a new client or visitor message refreshes the unread counts.
    useEffect(() => {
        if (!enabled) return undefined;
        const token = window.localStorage.getItem('access_token');
        if (!token) return undefined;

        const ws = new WebSocket(`${getGuestWatchWebSocketUrl()}?token=${token}`);
        ws.onmessage = (event) => {
            try {
                const { type } = JSON.parse(event.data);
                if (onCommsRef.current) return;
                if (type === 'new_message' || type === 'client_message') {
                    queryClient.invalidateQueries({ queryKey: queryKeys.admin.clients });
                    queryClient.invalidateQueries({ queryKey: queryKeys.admin.guestSessions });
                }
                if (type === 'direct_support') {
                    queryClient.invalidateQueries({ queryKey: queryKeys.admin.chat.direct, exact: true });
                }
            } catch {
                // Ignore malformed frames.
            }
        };
        return () => closeSocket(ws);
    }, [enabled, queryClient]);

    // localStorage is only read once data exists, which never happens during SSR.
    const newLeads = leadCount != null && !onLeads ? Math.max(0, leadCount - readSeen(SEEN_KEYS.leads)) : 0;
    const newReviews = reviewCount != null && !onReviews ? Math.max(0, reviewCount - readSeen(SEEN_KEYS.reviews)) : 0;
    const unreadMessages = onComms
        ? 0
        : sumUnread(clients.data ?? []) + sumUnread(guests.data ?? []) + countSupportPending(direct.data);

    return {
        leads: newLeads,
        reviews: newReviews,
        messages: unreadMessages,
        total: newLeads + newReviews + unreadMessages,
    };
}
