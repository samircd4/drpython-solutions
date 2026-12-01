'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useMutation } from '@tanstack/react-query';
import { api, isAuthenticated, getWebSocketUrl, getGuestWebSocketUrl } from '@/lib/api';
import ChatWidgetWindow, { STATUS } from '@/components/chat/ChatWidgetWindow';
import ChatMessageList from '@/components/chat/ChatMessageList';
import ChatComposer from '@/components/chat/ChatComposer';
import ChatToggle from '@/components/chat/ChatToggle';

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

/** Returns the current page pathname for the "identify" packet. */
function getCurrentPage() {
    if (typeof window === 'undefined') return '';
    return window.location.pathname;
}

// ─── Play Notification Sound ──────────────────────────────────────────────────
function playNotificationSound() {
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();
        if (ctx.state === 'suspended') {
            ctx.resume();
        }
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(783.99, now); // G5
        gain1.gain.setValueAtTime(0.08, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1046.50, now + 0.08); // C6
        gain2.gain.setValueAtTime(0.08, now + 0.08);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        
        osc1.start(now);
        osc1.stop(now + 0.3);
        osc2.start(now + 0.08);
        osc2.stop(now + 0.38);
    } catch (e) {
        console.warn('Could not play notification sound:', e);
    }
}

/** Normalise an API / WebSocket message into the widget's shape. */
function toWidgetMessage(m, fromMe) {
    return {
        id: m.id,
        text: m.text,
        fromMe,
        timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
        is_read: m.is_read,
        attachment: m.attachment || null,
        attachment_name: m.attachment_name || null,
        attachment_size: m.attachment_size ?? null,
    };
}

/** Pull a readable message out of an API error. */
function uploadErrorMessage(err) {
    const data = err?.data;
    const first = (v) => (Array.isArray(v) ? v[0] : v);
    return (
        first(data?.attachment) ||
        first(data?.text) ||
        first(data?.detail) ||
        first(data?.error) ||
        "Couldn't send. Check your connection and try again."
    );
}

// ─── Main Chatbot component ───────────────────────────────────────────────────

export default function Chatbot() {
    const [isOpen, setIsOpen] = useState(false);

    // Auth detection (client-side only)
    const [authChecked, setAuthChecked] = useState(false);
    const [userIsAuth, setUserIsAuth] = useState(false);
    const [threadId, setThreadId] = useState(null);

    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [isConnected, setIsConnected] = useState(false);
    const [isAdminOnline, setIsAdminOnline] = useState(false);
    const [isAdminTyping, setIsAdminTyping] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [hasOpened, setHasOpened] = useState(false);

    const ws = useRef(null);
    const scrollRef = useRef(null);
    const chatRef = useRef(null);
    const typingTimeoutRef = useRef(null);
    const isTypingRef = useRef(false);
    const reconnectTimerRef = useRef(null);
    const guestSessionId = useRef(null);
    const reconnectAttemptRef = useRef(0);
    const adminTypingTimerRef = useRef(null);
    const isOpenRef = useRef(false);

    // ── Auth check (once, client-side) ──────────────────────────────────────
    useEffect(() => {
        const authed = isAuthenticated();
        setUserIsAuth(authed);

        if (authed) {
            api.getMe().then(me => {
                if (me?.chat_thread_id) {
                    const tId = String(me.chat_thread_id);
                    setThreadId(tId);
                    localStorage.setItem('chat_thread_id', tId);
                }
            }).catch(() => {
                const stored = localStorage.getItem('chat_thread_id');
                if (stored) setThreadId(stored);
            });
        } else {
            guestSessionId.current = getOrCreateGuestSessionId();
        }
        setAuthChecked(true);
    }, []);

    // ── Load Authenticated Client Chat History ────────────────────────────────
    useEffect(() => {
        if (userIsAuth && threadId) {
            api.getChatMessages(threadId, false)
                .then(chatLog => {
                    const history = (chatLog || []).map(m => toWidgetMessage(m, m.from_client));
                    setMessages(history);
                })
                .catch(err => console.error('[Chatbot] Failed to load history:', err));
        }
    }, [userIsAuth, threadId]);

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

    // ── WebSocket lifecycle ──────────────────────────────────────────────────
    const connectWebSocket = useCallback(() => {
        if (!authChecked) return;
        if (ws.current && ws.current.readyState <= WebSocket.OPEN) return;

        let url;
        if (userIsAuth && threadId) {
            const token = localStorage.getItem('access_token') || '';
            url = `${getWebSocketUrl(threadId)}?token=${token}`;
        } else if (!userIsAuth && guestSessionId.current) {
            url = getGuestWebSocketUrl(guestSessionId.current);
        } else {
            return; // Nothing to connect to yet
        }

        const socket = new WebSocket(url);
        ws.current = socket;

        socket.onopen = () => {
            setIsConnected(true);
            reconnectAttemptRef.current = 0;

            // Announce our presence
            socket.send(JSON.stringify({ type: 'presence', status: 'online' }));

            // If we are currently open, send read receipt immediately
            if (isOpenRef.current) {
                socket.send(JSON.stringify({ type: 'read_receipt' }));
            }

            // For guests: send identify packet so admin sees context
            if (!userIsAuth) {
                socket.send(JSON.stringify({
                    type: 'identify',
                    page: getCurrentPage(),
                }));
            }
        };

        socket.onmessage = (event) => {
            const data = JSON.parse(event.data);

            if (data.type === 'history') {
                // Full message history received on connect
                const history = (data.messages || []).map(m =>
                    toWidgetMessage(m, userIsAuth ? m.from_client : m.from_guest)
                );
                setMessages(history);
                return;
            }

            if (data.type === 'message' || data.message) {
                // Clear typing indicator when a new message arrives
                setIsAdminTyping(false);
                if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);

                const raw = data.message || data;
                const isFromMe = userIsAuth
                    ? raw.from_client === true
                    : raw.from_guest === true;

                const msg = toWidgetMessage({ ...raw, id: raw.id || Date.now() }, isFromMe);

                setMessages(prev => {
                    // Deduplicate by id
                    if (prev.some(m => m.id === msg.id)) return prev;
                    return [...prev, msg];
                });

                // Play notification sound if message is from admin, and either:
                // - The chatbot window is closed/minimized
                // - The browser tab/window is in the background (hidden)
                if (!isFromMe && (!isOpenRef.current || document.hidden)) {
                    playNotificationSound();
                }

                // Send read receipt back if we are currently open and message is from admin
                if (!isFromMe) {
                    if (isOpenRef.current) {
                        if (ws.current && ws.current.readyState === WebSocket.OPEN) {
                            ws.current.send(JSON.stringify({ type: 'read_receipt' }));
                        }
                    } else {
                        // For guests: auto-open the chat window so they see the reply
                        if (!userIsAuth) {
                            setIsOpen(true);
                        } else {
                            // For authenticated clients: just increment the badge
                            setUnreadCount(c => c + 1);
                        }
                    }
                }
                return;
            }

            if (data.type === 'read_receipt') {
                // Admin read our messages
                setMessages(prev => prev.map(m =>
                    m.fromMe && !m.status ? { ...m, is_read: true } : m
                ));
                return;
            }

            if (data.type === 'typing') {
                const isStaff = data.is_staff;
                const isOtherParty = userIsAuth ? isStaff : (data.from_guest === false || isStaff);
                if (isOtherParty || isStaff) {
                    if (data.is_typing) {
                        setIsAdminTyping(true);
                        if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);
                        // Auto-clear typing indicator after 4 seconds of inactivity
                        adminTypingTimerRef.current = setTimeout(() => {
                            setIsAdminTyping(false);
                        }, 4000);
                    } else {
                        setIsAdminTyping(false);
                        if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);
                    }
                }
                return;
            }

            if (data.type === 'presence') {
                const isStaff = data.is_staff || !data.from_guest;
                if (isStaff) {
                    setIsAdminOnline(data.status === 'online');
                    // Clear typing indicator when admin goes offline
                    if (data.status === 'offline') {
                        setIsAdminTyping(false);
                        if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);
                    }
                }
                return;
            }
        };

        socket.onerror = (e) => {
            console.warn('[Chatbot] WebSocket error:', e);
        };

        socket.onclose = () => {
            setIsConnected(false);
            setIsAdminOnline(false);
            setIsAdminTyping(false);
            if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);

            // Reconnect with exponential backoff + random jitter (up to 30s)
            const attempts = reconnectAttemptRef.current;
            const delay = Math.min(1000 * Math.pow(2, attempts), 30000) + Math.random() * 1000;
            reconnectAttemptRef.current += 1;

            reconnectTimerRef.current = setTimeout(() => {
                ws.current = null;
                connectWebSocket();
            }, delay);
        };
    }, [authChecked, userIsAuth, threadId]);

    // Connect as soon as we know who the user is
    useEffect(() => {
        if (authChecked) {
            connectWebSocket();
        }
        return () => {
            clearTimeout(reconnectTimerRef.current);
            if (ws.current) {
                if (ws.current.readyState === WebSocket.OPEN) {
                    ws.current.send(JSON.stringify({ type: 'presence', status: 'offline' }));
                }
                ws.current.close();
                ws.current = null;
            }
        };
    }, [authChecked, connectWebSocket]);

    // Keep isOpenRef in sync with isOpen state
    useEffect(() => {
        isOpenRef.current = isOpen;
        if (isOpen) {
            setUnreadCount(0);
            setHasOpened(true);
            if (ws.current && ws.current.readyState === WebSocket.OPEN) {
                ws.current.send(JSON.stringify({ type: 'read_receipt' }));
            }
            setTimeout(() => {
                if (scrollRef.current) {
                    scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
                }
            }, 100);
        }
    }, [isOpen]);

    // ── Typing status ────────────────────────────────────────────────────────
    const sendTypingStatus = useCallback((typing) => {
        if (!ws.current || ws.current.readyState !== WebSocket.OPEN) return;
        if (isTypingRef.current === typing) return;
        isTypingRef.current = typing;
        ws.current.send(JSON.stringify({ type: 'typing', is_typing: typing }));
    }, []);

    const handleInputChange = (e) => {
        setInput(e.target.value);
        sendTypingStatus(true);
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => sendTypingStatus(false), 1500);
    };

    // ── Send a message with a file (signed-in clients, REST upload) ─────────
    // The server saves the file and broadcasts the message over the thread's
    // WebSocket; the echo and this response share an id, so dedupe handles it.
    const uploadMutation = useMutation({
        mutationFn: ({ text, file }) => api.sendChatMessageWithAttachment(text, file),
    });

    const sendWithAttachment = async ({ text, file }, tempId = `tmp-${Date.now()}`) => {
        const optimistic = {
            id: tempId,
            text,
            fromMe: true,
            timestamp: new Date(),
            is_read: false,
            attachment: null,
            attachment_name: file.name,
            attachment_size: file.size,
            status: 'sending',
            pending: { text, file },
        };
        setMessages(prev => [...prev.filter(m => m.id !== tempId), optimistic]);

        try {
            const saved = await uploadMutation.mutateAsync({ text, file });
            const msg = toWidgetMessage(saved, true);
            setMessages(prev => {
                const rest = prev.filter(m => m.id !== tempId);
                return rest.some(m => m.id === msg.id) ? rest : [...rest, msg];
            });
        } catch (err) {
            setMessages(prev => prev.map(m =>
                m.id === tempId ? { ...m, status: 'failed', error: uploadErrorMessage(err) } : m
            ));
        }
    };

    const retryMessage = (msg) => {
        if (msg.pending?.file) sendWithAttachment(msg.pending, msg.id);
    };

    // ── Send message ─────────────────────────────────────────────────────────
    const handleSend = async ({ text, file }) => {
        if ((!text && !file) || isSending) return false;

        // Stop typing indicator
        sendTypingStatus(false);
        clearTimeout(typingTimeoutRef.current);

        if (file) {
            if (!userIsAuth) return false;
            setInput('');
            sendWithAttachment({ text, file });
            return true;
        }

        setIsSending(true);
        try {
            if (ws.current && ws.current.readyState === WebSocket.OPEN) {
                ws.current.send(JSON.stringify({ message: text }));
                setInput('');
                return true;
            }
            // Socket not open — try reconnecting, then retry once
            console.warn('[Chatbot] WebSocket not open, attempting reconnect...');
            ws.current = null;
            connectWebSocket();
            await new Promise(resolve => setTimeout(resolve, 1500));
            if (ws.current && ws.current.readyState === WebSocket.OPEN) {
                ws.current.send(JSON.stringify({ message: text }));
                setInput('');
                return true;
            }
            console.error('[Chatbot] Failed to send: WebSocket still not connected');
            return false;
        } catch (err) {
            console.error('[Chatbot] Send error:', err);
            return false;
        } finally {
            setIsSending(false);
        }
    };

    // ── Close on outside click ───────────────────────────────────────────────
    useEffect(() => {
        const handler = (e) => {
            if (isOpen &&
                chatRef.current &&
                !chatRef.current.contains(e.target) &&
                !e.target.closest('.chatbot-toggle')
            ) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            const t = setTimeout(() => document.addEventListener('click', handler), 0);
            return () => { clearTimeout(t); document.removeEventListener('click', handler); };
        }
    }, [isOpen]);

    // ── Keyboard: Esc closes; focus moves into the window and back ──────────
    const toggleRef = useRef(null);
    const wasOpenRef = useRef(false);
    useEffect(() => {
        if (isOpen) {
            const t = setTimeout(() => document.getElementById('chatbot-message-input')?.focus(), 50);
            const onKey = (e) => { if (e.key === 'Escape') setIsOpen(false); };
            document.addEventListener('keydown', onKey);
            wasOpenRef.current = true;
            return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); };
        }
        if (wasOpenRef.current) {
            wasOpenRef.current = false;
            // The toggle re-mounts after the close animation starts.
            const t = setTimeout(() => toggleRef.current?.focus(), 50);
            return () => clearTimeout(t);
        }
    }, [isOpen]);

    // ── Status ───────────────────────────────────────────────────────────────
    const status = isAdminTyping
        ? 'typing'
        : isAdminOnline
            ? 'online'
            : isConnected
                ? 'away'
                : 'connecting';

    const reduceMotion = useReducedMotion();
    const panelMotion = reduceMotion
        ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
        : {
            initial: { opacity: 0, y: 16 },
            animate: { opacity: 1, y: 0 },
            exit: { opacity: 0, y: 16 },
            transition: { duration: 0.2, ease: 'easeOut' },
        };

    return (
        <>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        key="chat-window"
                        {...panelMotion}
                        className="fixed inset-x-0 bottom-0 z-[110] sm:inset-x-auto sm:right-6 sm:bottom-6"
                    >
                        <ChatWidgetWindow
                            ref={chatRef}
                            scrollRef={scrollRef}
                            status={status}
                            onClose={() => setIsOpen(false)}
                            className="h-[min(600px,calc(100dvh-4rem))] w-full rounded-t-2xl sm:h-[min(640px,calc(100dvh-3rem))] sm:w-[400px] sm:rounded-2xl"
                            body={(now) =>
                                messages.length === 0 && !isAdminTyping ? (
                                    <div className="flex h-full flex-col justify-end pb-2">
                                        <p className="text-sm font-semibold text-foreground">
                                            Questions before you start?
                                        </p>
                                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                                            Ask about your project, pricing or timeline. A real person replies, usually within a few hours.
                                        </p>
                                        {!userIsAuth && (
                                            <p className="mt-3 text-xs text-muted-foreground">
                                                Need to share a file?{' '}
                                                <a href="/admin/login" className="font-medium text-brand-ink underline underline-offset-4">
                                                    Sign in
                                                </a>{' '}
                                                to attach it.
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <ChatMessageList
                                        messages={messages}
                                        isTyping={isAdminTyping}
                                        onRetry={retryMessage}
                                        now={now}
                                    />
                                )
                            }
                            footer={
                                <ChatComposer
                                    value={input}
                                    onChange={handleInputChange}
                                    onSend={handleSend}
                                    disabled={!isConnected}
                                    sending={isSending}
                                    canAttach={userIsAuth}
                                />
                            }
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {!isOpen && (
                <div className="fixed right-4 bottom-4 z-[100] sm:right-6 sm:bottom-6">
                    <ChatToggle
                        ref={toggleRef}
                        onClick={() => setIsOpen(true)}
                        unreadCount={unreadCount}
                        dotClass={STATUS[status]?.dot}
                    />
                </div>
            )}
        </>
    );
}
