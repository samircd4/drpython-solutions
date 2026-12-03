'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sendErrorMessage } from '@/lib/chat-messages';

/**
 * Behaviour shared by every open conversation (admin inbox and the client/seller dashboard):
 * the typing signal, optimistic sends and keeping the newest message in view.
 */

const TYPING_IDLE_MS = 1500;

/**
 * Typing status for the other side: "true" on the first keystroke, "false" after 1.5 s idle
 * or on send. `signal(isTyping)` delivers it (thread socket or guest-watch socket).
 */
export function useTypingSignal(signal) {
    const typing = useRef(false);
    const timer = useRef(null);
    const set = useCallback(
        (value) => {
            if (typing.current === value) return;
            typing.current = value;
            signal(value);
        },
        [signal],
    );
    const onInput = useCallback(() => {
        set(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => set(false), TYPING_IDLE_MS);
    }, [set]);
    const stop = useCallback(() => {
        clearTimeout(timer.current);
        set(false);
    }, [set]);
    // Leaving the conversation mid-word clears the indicator on the other side.
    useEffect(() => stop, [stop]);
    return { onInput, stop };
}

/**
 * Optimistic bubbles while a send is in flight, kept outside the query cache. A failed send
 * stays with Retry. `send(payload)` returns the mutation promise; `payload` is
 * `{ text, file?, replyTo? }` where `replyTo` is the composer's `{ id, name, text }`.
 */
export function usePendingSends(send) {
    const [pending, setPending] = useState([]);
    const run = useCallback(
        async (payload, id = `tmp-${Date.now()}`) => {
            const bubble = {
                id,
                text: payload.text,
                fromMe: true,
                timestamp: new Date(),
                is_read: false,
                attachment: null,
                attachment_name: payload.file?.name ?? null,
                attachment_size: payload.file?.size ?? null,
                sender: null,
                replyTo: payload.replyTo
                    ? { id: payload.replyTo.id, text: payload.replyTo.text, attachmentName: null, senderName: payload.replyTo.name }
                    : null,
                status: 'sending',
                pending: payload,
            };
            setPending((list) => [...list.filter((m) => m.id !== id), bubble]);
            try {
                await send(payload);
                setPending((list) => list.filter((m) => m.id !== id));
            } catch (err) {
                setPending((list) =>
                    list.map((m) => (m.id === id ? { ...m, status: 'failed', error: sendErrorMessage(err) } : m)),
                );
            }
        },
        [send],
    );
    const retry = useCallback((msg) => run(msg.pending, msg.id), [run]);
    return { pending, run, retry };
}

/**
 * Keep the newest message in view: always on open, otherwise only if we were near the bottom.
 * `dep` must change whenever a new message lands. Include the newest message's id, not just the
 * count: a refetched page of a long thread gains a message at the bottom and loses one at the top.
 */
export function useStickToBottom(dep, resetKey) {
    const ref = useRef(null);
    const nearBottom = useRef(true);
    const onScroll = () => {
        const el = ref.current;
        if (el) nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };
    useLayoutEffect(() => {
        nearBottom.current = true;
    }, [resetKey]);
    useLayoutEffect(() => {
        const el = ref.current;
        if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
    }, [dep, resetKey]);
    // Images and file previews load after the first paint and push the newest message down:
    // stay pinned while the content grows, unless the reader has scrolled up.
    useEffect(() => {
        const el = ref.current;
        const content = el?.firstElementChild;
        if (!content || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(() => {
            if (nearBottom.current) el.scrollTop = el.scrollHeight;
        });
        observer.observe(content);
        return () => observer.disconnect();
    }, [resetKey]);
    return { ref, onScroll };
}

/**
 * Whether the info card beside a conversation is open. From `xl` up it is a column that starts
 * open and remembers the choice (localStorage `storageKey`); below `xl` it is a sheet that
 * starts closed, so the chat keeps the whole screen.
 */
export function useInfoPanel(isWide, storageKey = 'chat-info-open') {
    const [wideOpen, setWideOpen] = useState(true);
    const [sheetOpen, setSheetOpen] = useState(false);

    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(storageKey);
            // Read after mount so the server and first client render agree (as in useMe).
            // eslint-disable-next-line react-hooks/set-state-in-effect
            if (saved != null) setWideOpen(saved === '1');
        } catch {
            // Private mode: keep the default.
        }
    }, [storageKey]);

    const setOpen = useCallback(
        (value) => {
            if (!isWide) {
                setSheetOpen(value);
                return;
            }
            setWideOpen(value);
            try {
                window.localStorage.setItem(storageKey, value ? '1' : '0');
            } catch {
                // Not saved; fine.
            }
        },
        [isWide, storageKey],
    );

    return { open: isWide ? wideOpen : sheetOpen, setOpen };
}
