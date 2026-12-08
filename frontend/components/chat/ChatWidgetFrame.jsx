'use client';

import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import ChatToggle from '@/components/chat/ChatToggle';
import ChatWidgetWindow, { STATUS } from '@/components/chat/ChatWidgetWindow';

export const WIDGET_INPUT_ID = 'chatbot-message-input';

/**
 * The floating chat on the public site: the round toggle, and the window it opens. Shared by
 * the visitor chat and the signed-in member's support chat, which supply the content.
 * Esc or a click outside closes it; focus moves into the box on open and back to the toggle
 * on close.
 */
export default function ChatWidgetFrame({ isOpen, onOpenChange, status, unreadCount = 0, scrollRef, body, footer }) {
    const chatRef = useRef(null);
    const toggleRef = useRef(null);
    const wasOpenRef = useRef(false);
    const reduceMotion = useReducedMotion();

    // Close on a click outside the window.
    useEffect(() => {
        if (!isOpen) return undefined;
        const handler = (e) => {
            if (chatRef.current && !chatRef.current.contains(e.target) && !e.target.closest('.chatbot-toggle')) {
                onOpenChange(false);
            }
        };
        const t = setTimeout(() => document.addEventListener('click', handler), 0);
        return () => {
            clearTimeout(t);
            document.removeEventListener('click', handler);
        };
    }, [isOpen, onOpenChange]);

    // Keyboard: Esc closes; focus moves into the window and back.
    useEffect(() => {
        if (isOpen) {
            const t = setTimeout(() => document.getElementById(WIDGET_INPUT_ID)?.focus(), 50);
            const onKey = (e) => {
                if (e.key === 'Escape') onOpenChange(false);
            };
            document.addEventListener('keydown', onKey);
            wasOpenRef.current = true;
            return () => {
                clearTimeout(t);
                document.removeEventListener('keydown', onKey);
            };
        }
        if (wasOpenRef.current) {
            wasOpenRef.current = false;
            // The toggle re-mounts after the close animation starts.
            const t = setTimeout(() => toggleRef.current?.focus(), 50);
            return () => clearTimeout(t);
        }
        return undefined;
    }, [isOpen, onOpenChange]);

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
                            onClose={() => onOpenChange(false)}
                            className="h-[min(600px,calc(100dvh-4rem))] w-full rounded-t-2xl sm:h-[min(640px,calc(100dvh-3rem))] sm:w-[400px] sm:rounded-2xl"
                            body={body}
                            footer={footer}
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {!isOpen && (
                <div className="fixed right-4 bottom-4 z-[100] sm:right-6 sm:bottom-6">
                    <ChatToggle
                        ref={toggleRef}
                        onClick={() => onOpenChange(true)}
                        unreadCount={unreadCount}
                        dotClass={STATUS[status]?.dot}
                    />
                </div>
            )}
        </>
    );
}

/** The widget's empty state: what to ask, and for visitors how to attach a file. */
export function WidgetIntro({ signInHint = false }) {
    return (
        <div className="flex h-full flex-col justify-end pb-2">
            <p className="text-sm font-semibold text-foreground">Questions before you start?</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Ask about your project, pricing or timeline. A real person replies, usually within a few hours.
            </p>
            {signInHint && (
                <p className="mt-3 text-xs text-muted-foreground">
                    Need to share a file?{' '}
                    <a href="/admin/login" className="font-medium text-brand-ink underline underline-offset-4">
                        Sign in
                    </a>{' '}
                    to attach it.
                </p>
            )}
        </div>
    );
}
