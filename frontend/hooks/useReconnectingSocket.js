'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { closeSocket } from '@/lib/close-socket';

/**
 * One WebSocket that keeps itself connected, shared by every chat socket (admin inbox, open
 * thread, client dashboard).
 *
 * - `getUrl()` is awaited before every attempt, so each one gets a fresh token. Returning null
 *   (signed out, refresh failed) stops trying: status `closed`.
 * - A dropped socket retries after 2 s, 4 s, 8 s, 16 s, then every 30 s, without a limit, and
 *   at once when the browser comes back online or the tab becomes visible again.
 * - `4003` (not allowed) and `4004` (no such socket) are final: retrying can't fix them.
 * - `onReconnect()` runs when a connection opens after an earlier one dropped: refetch what
 *   may have been missed while it was down.
 *
 * Status: `idle` (not enabled), `connecting` (first attempt), `open`, `reconnecting`, `closed`.
 * Handlers may change every render; only `enabled` and `connectionKey` reconnect.
 */

const FINAL_CLOSE_CODES = new Set([4003, 4004]);
const MAX_DELAY_MS = 30_000;

/** Wait before retry number `attempt` (0-based): 2 s, 4 s, 8 s, 16 s, then 30 s. */
export function reconnectDelay(attempt) {
    return Math.min(2000 * 2 ** attempt, MAX_DELAY_MS);
}

function sendOn(ws, payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
        return true;
    }
    return false;
}

export function useReconnectingSocket({ connectionKey, enabled = true, getUrl, onMessage, onOpen, onReconnect }) {
    const wsRef = useRef(null);
    const handlers = useRef({});
    // Status is tagged with the connection it belongs to, so a new key starts at "connecting".
    const [state, setState] = useState({ key: null, status: 'connecting' });

    useEffect(() => {
        handlers.current = { getUrl, onMessage, onOpen, onReconnect };
    });

    useEffect(() => {
        if (!enabled) return undefined;
        const key = connectionKey;
        const report = (status) => setState({ key, status });
        let cancelled = false;
        let busy = false; // an attempt is underway or a socket is open
        let opened = false;
        let attempt = 0;
        let timer = null;
        let ws = null;

        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(connect, reconnectDelay(attempt));
            attempt += 1;
        };

        async function connect() {
            timer = null;
            busy = true;
            let url = null;
            try {
                url = await handlers.current.getUrl();
            } catch {
                url = null;
            }
            if (cancelled) return;
            if (!url) {
                busy = false;
                report('closed');
                return;
            }
            const socket = new WebSocket(url);
            ws = socket;
            wsRef.current = socket;
            const send = (payload) => sendOn(socket, payload);

            socket.onopen = () => {
                const again = opened;
                opened = true;
                attempt = 0;
                report('open');
                handlers.current.onOpen?.(send);
                if (again) handlers.current.onReconnect?.();
            };
            socket.onmessage = (frame) => {
                let data;
                try {
                    data = JSON.parse(frame.data);
                } catch {
                    return;
                }
                handlers.current.onMessage?.(data, send);
            };
            socket.onclose = (event) => {
                busy = false;
                if (wsRef.current === socket) wsRef.current = null;
                if (cancelled) return;
                if (FINAL_CLOSE_CODES.has(event.code)) {
                    report('closed');
                    return;
                }
                report('reconnecting');
                schedule();
            };
        }

        // Back online or back on the tab: don't sit out the rest of the backoff.
        const retryNow = () => {
            if (cancelled || busy || timer == null) return;
            if (document.visibilityState === 'hidden') return;
            clearTimeout(timer);
            connect();
        };

        connect();
        window.addEventListener('online', retryNow);
        document.addEventListener('visibilitychange', retryNow);

        return () => {
            cancelled = true;
            clearTimeout(timer);
            window.removeEventListener('online', retryNow);
            document.removeEventListener('visibilitychange', retryNow);
            if (ws) closeSocket(ws);
            if (wsRef.current === ws) wsRef.current = null;
        };
    }, [enabled, connectionKey]);

    const send = useCallback((payload) => sendOn(wsRef.current, payload), []);

    let status = 'idle';
    if (enabled) status = state.key === connectionKey ? state.status : 'connecting';
    return { status, send };
}

/** Whether a status means live updates are currently missing (worth telling the user). */
export function isSocketDown(status) {
    return status === 'reconnecting' || status === 'closed';
}
