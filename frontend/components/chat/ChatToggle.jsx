'use client';

import { forwardRef } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Floating button that opens the chat widget. */
const ChatToggle = forwardRef(function ChatToggle({ onClick, unreadCount = 0, dotClass, className }, ref) {
    const label = unreadCount > 0
        ? `Open chat, ${unreadCount} unread message${unreadCount === 1 ? '' : 's'}`
        : 'Open chat';

    return (
        <Button
            ref={ref}
            type="button"
            onClick={onClick}
            aria-label={label}
            className={cn(
                'chatbot-toggle theme-light relative size-14 rounded-2xl bg-primary text-primary-foreground shadow-lg transition-[box-shadow,transform] hover:scale-[1.02] hover:bg-primary hover:shadow-glow-teal motion-reduce:transition-none motion-reduce:hover:scale-100',
                className
            )}
        >
            <MessageSquare className="size-6" aria-hidden="true" />
            {unreadCount > 0 && (
                <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 font-mono text-xs font-semibold text-primary-foreground ring-2 ring-background"
                >
                    {unreadCount > 9 ? '9+' : unreadCount}
                </span>
            )}
            {dotClass && (
                <span
                    aria-hidden="true"
                    className={cn('absolute right-1 bottom-1 size-2.5 rounded-full ring-2 ring-primary', dotClass)}
                />
            )}
        </Button>
    );
});

export default ChatToggle;
