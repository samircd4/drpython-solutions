'use client';

import { forwardRef, useEffect, useState } from 'react';
import { Headphones, X } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { formatClock } from '@/lib/chat-time';
import { cn } from '@/lib/utils';

/** The visitor's local date and time, refreshed on each minute boundary. */
function useNow() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        let interval;
        const timeout = setTimeout(() => {
            setNow(new Date());
            interval = setInterval(() => setNow(new Date()), 60_000);
        }, 60_000 - (Date.now() % 60_000));
        return () => {
            clearTimeout(timeout);
            clearInterval(interval);
        };
    }, []);
    return now;
}

export const STATUS = {
    typing: { label: 'Typing…', dot: 'bg-emerald-400' },
    online: { label: 'Online now', dot: 'bg-emerald-400' },
    away: { label: 'We reply within a few hours', dot: 'bg-muted-foreground' },
    connecting: { label: 'Connecting…', dot: 'bg-muted-foreground/50' },
};

/**
 * Chat window shell: teal header with status and the visitor's local date and
 * time, a scrolling body and a footer slot for the composer.
 * `children(now)` renders the body so day labels use the same clock.
 */
const ChatWidgetWindow = forwardRef(function ChatWidgetWindow(
    { status = 'connecting', onClose, scrollRef, body, footer, className, ...rest },
    ref
) {
    const now = useNow();
    const s = STATUS[status] ?? STATUS.connecting;

    return (
        <div
            ref={ref}
            role="dialog"
            aria-modal="false"
            aria-labelledby="chat-widget-title"
            className={cn(
                'theme-light flex flex-col overflow-hidden border border-border bg-card text-foreground shadow-2xl',
                className
            )}
            {...rest}
        >
            <header className="theme-teal shrink-0 bg-background px-4 py-3 text-foreground">
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Avatar className="size-10 rounded-xl">
                            <AvatarFallback className="rounded-xl bg-card text-brand-ink">
                                <Headphones className="size-5" aria-hidden="true" />
                            </AvatarFallback>
                        </Avatar>
                        <span
                            className={cn(
                                'absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-background',
                                s.dot
                            )}
                            aria-hidden="true"
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h2 id="chat-widget-title" className="text-sm leading-tight font-semibold">
                            DrPython support
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground" aria-live="polite">
                            {s.label}
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={onClose}
                        aria-label="Close chat"
                        className="size-11 text-foreground hover:bg-accent hover:text-foreground"
                    >
                        <X className="size-5" />
                    </Button>
                </div>
                <time
                    dateTime={now.toISOString()}
                    className="mt-2 block border-t border-border pt-2 font-mono text-xs text-muted-foreground"
                >
                    <span className="sr-only">Your local time: </span>
                    {formatClock(now)}
                </time>
            </header>

            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background px-4 py-3">
                {typeof body === 'function' ? body(now) : body}
            </div>

            {footer}
        </div>
    );
});

export default ChatWidgetWindow;
