'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useReconnectingSocket } from '@/hooks/useReconnectingSocket';
import { usePathname } from 'next/navigation';
import { isAuthenticated, getGuestWebSocketUrl } from '@/lib/api';
import ChatMessageList from '@/components/chat/ChatMessageList';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatWidgetFrame, { WIDGET_INPUT_ID, WidgetIntro } from '@/components/chat/ChatWidgetFrame';
import MemberChatWidget from '@/components/chat/MemberChatWidget';
import { useMe } from '@/hooks/useMe';
import { playNotificationSound, toChatMessage } from '@/lib/chat-messages';
import { detectCountry } from '@/lib/geo';

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Returns the UUID that identifies this anonymous browser session.
 * Creates and persists one in localStorage on first visit.
 */
function getOrCreateGuestSessionId() {
    if (typeof window === 'undefined') return null;
    let id = localStorage.getItem('guest_chat_session_id');
    if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem('guest_chat_session_id', id);
    }
    return id;
}

/**
 * What a visitor tells staff when the chat connects or they change page: the full page URL
 * (the server keeps only http(s) URLs) and the browser's own time zone.
 */
function visitorContext() {
    if (typeof window === 'undefined') return {};
    let timezone = '';
    try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
        // Very old browser: leave it out.
    }
    return { page: window.location.href, timezone };
}

const COUNTRY_KEY = 'chat_visitor_country';

/**
 * The visitor's country, looked up from their IP (lib/geo.js) only once they open the chat,
 * and once per browser session. '' when the lookup fails, so staff see a dash, not a guess.
 */
async function visitorCountry() {
    try {
        const cached = sessionStorage.getItem(COUNTRY_KEY);
        if (cached != null) return cached;
    } catch {
        // No storage: look it up anyway.
    }
    const country = await detectCountry();
    try {
        sessionStorage.setItem(COUNTRY_KEY, country);
    } catch {
        // Not cached; fine.
    }
    return country;
}

// ─── Main Chatbot component ───────────────────────────────────────────────────

/**
 * The public site's chat. A signed-in client or seller gets their support thread over the
 * page's shared socket (MemberChatWidget); staff get nothing (they answer from the inbox);
 * a visitor gets the guest chat, keyed by a UUID kept in the browser.
 */
export default function Chatbot() {
    const [hasToken, setHasToken] = useState(null); // null until checked after mount
    const me = useMe();

    useEffect(() => {
        // Reading localStorage after mount keeps the server and first client render equal.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setHasToken(isAuthenticated());
    }, []);

    if (hasToken == null) return null;
    if (!hasToken) return <GuestChat />;
    if (me.isPending) return null;
    if (!me.data) return <GuestChat />; // the stored session has ended
    if (me.data.is_staff) return null;
    return <MemberChatWidget me={me.data} />;
}

/** The anonymous visitor's chat over ws/guest/ (reconnects through useReconnectingSocket). */
function GuestChat() {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isAdminOnline, setIsAdminOnline] = useState(false);
    const [isAdminTyping, setIsAdminTyping] = useState(false);
    const [sessionId, setSessionId] = useState(null);

    const scrollRef = useRef(null);
    const typingTimeoutRef = useRef(null);
    const isTypingRef = useRef(false);
    const adminTypingTimerRef = useRef(null);
    const isOpenRef = useRef(false);

    useEffect(() => {
        // localStorage is only readable after mount.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSessionId(getOrCreateGuestSessionId());
        return () => clearTimeout(adminTypingTimerRef.current);
    }, []);

    // ── Auto-scroll ──────────────────────────────────────────────────────────
    useEffect(() => {
        const scrollToBottom = () => {
            if (scrollRef.current) {
                scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
            }
        };
        scrollToBottom();
        const timeoutId = setTimeout(scrollToBottom, 100);
        return () => clearTimeout(timeoutId);
    }, [messages, isAdminTyping]);

    const onMessage = (data, send) => {
        if (data.type === 'history') {
            setMessages((data.messages || []).map((m) => toChatMessage(m, m.from_guest)));
            return;
        }
        if (data.type === 'message' || data.message) {
            setIsAdminTyping(false);
            clearTimeout(adminTypingTimerRef.current);
            const raw = data.message || data;
            const isFromMe = raw.from_guest === true;
            const msg = toChatMessage({ ...raw, id: raw.id || Date.now() }, isFromMe);
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            if (!isFromMe) {
                if (!isOpenRef.current || document.hidden) playNotificationSound();
                if (isOpenRef.current) send({ type: 'read_receipt' });
                else setIsOpen(true); // open the chat so the visitor sees the reply
            }
            return;
        }
        if (data.type === 'read_receipt') {
            setMessages((prev) => prev.map((m) => (m.fromMe && !m.status ? { ...m, is_read: true } : m)));
            return;
        }
        if (data.type === 'typing') {
            if (data.from_guest === false || data.is_staff) {
                clearTimeout(adminTypingTimerRef.current);
                setIsAdminTyping(Boolean(data.is_typing));
                if (data.is_typing) adminTypingTimerRef.current = setTimeout(() => setIsAdminTyping(false), 4000);
            }
            return;
        }
        if (data.type === 'presence' && data.is_staff) {
            setIsAdminOnline(data.status === 'online');
            if (data.status === 'offline') {
                setIsAdminTyping(false);
                clearTimeout(adminTypingTimerRef.current);
            }
        }
    };

    const { status: connection, send } = useReconnectingSocket({
        connectionKey: sessionId,
        enabled: sessionId != null,
        getUrl: () => getGuestWebSocketUrl(sessionId),
        onOpen: (sendNow) => {
            if (isOpenRef.current) sendNow({ type: 'read_receipt' });
            // Staff see which page the visitor is on and their time zone.
            sendNow({ type: 'identify', ...visitorContext() });
        },
        onMessage,
    });
    const isConnected = connection === 'open';

    // A dropped socket can't say staff are online or typing.
    useEffect(() => {
        if (isConnected) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsAdminOnline(false);
        setIsAdminTyping(false);
    }, [isConnected]);

    // A visitor moving between pages tells staff where they are now.
    const pathname = usePathname();
    useEffect(() => {
        if (isConnected) send({ type: 'identify', ...visitorContext() });
    }, [pathname, isConnected, send]);

    // Opening the chat adds the visitor's country (looked up once per browser session).
    useEffect(() => {
        if (!isOpen || !isConnected) return undefined;
        let cancelled = false;
        visitorCountry().then((country) => {
            if (!cancelled && country) send({ type: 'identify', country });
        });
        return () => {
            cancelled = true;
        };
    }, [isOpen, isConnected, send]);

    useEffect(() => {
        isOpenRef.current = isOpen;
        if (isOpen) send({ type: 'read_receipt' });
    }, [isOpen, send]);

    // ── Typing status ────────────────────────────────────────────────────────
    const sendTypingStatus = useCallback(
        (typing) => {
            if (isTypingRef.current === typing) return;
            if (send({ type: 'typing', is_typing: typing })) isTypingRef.current = typing;
        },
        [send],
    );

    const handleInputChange = (e) => {
        setInput(e.target.value);
        sendTypingStatus(true);
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => sendTypingStatus(false), 1500);
    };

    // ── Send message (text only: visitors can't attach files) ────────────────
    const handleSend = async ({ text, file }) => {
        if (!text || file) return false;
        sendTypingStatus(false);
        clearTimeout(typingTimeoutRef.current);
        if (!send({ message: text })) return false;
        setInput('');
        return true;
    };

    const status = isAdminTyping ? 'typing' : isAdminOnline ? 'online' : isConnected ? 'away' : 'connecting';

    return (
        <ChatWidgetFrame
            isOpen={isOpen}
            onOpenChange={setIsOpen}
            status={status}
            scrollRef={scrollRef}
            body={(now) =>
                messages.length === 0 && !isAdminTyping ? (
                    <WidgetIntro signInHint />
                ) : (
                    <ChatMessageList messages={messages} isTyping={isAdminTyping} now={now} />
                )
            }
            footer={
                <ChatComposer
                    value={input}
                    onChange={handleInputChange}
                    onSend={handleSend}
                    disabled={!isConnected}
                    inputId={WIDGET_INPUT_ID}
                    attach="signin"
                />
            }
        />
    );
}
