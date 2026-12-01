'use client';

import { Fragment } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Check, CheckCheck, FileText, Loader2, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MessageAttachment from '@/components/chat/MessageAttachment';
import {
    formatDayLabel,
    formatFullDateTime,
    formatTime,
    groupMessagesByDay,
    toDate,
} from '@/lib/chat-time';
import { cn } from '@/lib/utils';

function DaySeparator({ date, now }) {
    const d = toDate(date);
    return (
        <li role="presentation" className="flex items-center gap-3 py-2">
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
            <time
                dateTime={d ? d.toISOString().slice(0, 10) : undefined}
                className="font-mono text-xs uppercase tracking-wider text-muted-foreground"
            >
                {formatDayLabel(d, now)}
            </time>
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
        </li>
    );
}

function MessageStatus({ msg }) {
    if (msg.status === 'sending') {
        return (
            <>
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span className="sr-only">Sending</span>
            </>
        );
    }
    if (msg.is_read) {
        return (
            <>
                <CheckCheck className="size-3.5" aria-hidden="true" />
                <span className="sr-only">Read</span>
            </>
        );
    }
    return (
        <>
            <Check className="size-3.5 opacity-75" aria-hidden="true" />
            <span className="sr-only">Sent</span>
        </>
    );
}

function MessageBubble({ msg, onRetry, reduceMotion }) {
    const mine = msg.fromMe;
    const d = toDate(msg.timestamp);
    const failed = msg.status === 'failed';

    return (
        <motion.li
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            className={cn(
                'flex flex-col',
                mine ? 'items-end' : 'items-start',
                msg.groupedWithPrev ? 'mt-1' : 'mt-3'
            )}
        >
            <div
                className={cn(
                    'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed wrap-break-word',
                    mine
                        ? 'rounded-br-md bg-primary text-primary-foreground'
                        : 'rounded-bl-md border border-border bg-muted text-foreground',
                    msg.status === 'sending' && 'opacity-80',
                    failed && 'ring-2 ring-destructive/60'
                )}
            >
                {msg.attachment && (
                    <MessageAttachment
                        url={msg.attachment}
                        name={msg.attachment_name}
                        size={msg.attachment_size}
                        tone={mine ? 'mine' : 'theirs'}
                        className={msg.text ? 'mb-2' : undefined}
                    />
                )}
                {!msg.attachment && msg.status && msg.attachment_name && (
                    <div
                        className={cn(
                            'flex max-w-60 items-center gap-2 rounded-lg border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-2',
                            msg.text && 'mb-2'
                        )}
                    >
                        <FileText className="size-5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{msg.attachment_name}</span>
                    </div>
                )}
                {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                <div
                    className={cn(
                        'mt-1 flex items-center justify-end gap-1 font-mono text-xs',
                        mine ? 'text-primary-foreground/80' : 'text-muted-foreground'
                    )}
                >
                    <time dateTime={d ? d.toISOString() : undefined} title={formatFullDateTime(d)}>
                        <span aria-hidden="true">{formatTime(d)}</span>
                        <span className="sr-only">{formatFullDateTime(d)}</span>
                    </time>
                    {mine && !failed && <MessageStatus msg={msg} />}
                </div>
            </div>
            {failed && (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-destructive" role="alert">
                    <AlertCircle className="size-3.5" aria-hidden="true" />
                    <span>{msg.error || "Couldn't send."}</span>
                    {onRetry && (
                        <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-xs"
                            onClick={() => onRetry(msg)}
                        >
                            <RotateCw className="size-3" aria-hidden="true" />
                            Retry
                        </Button>
                    )}
                </div>
            )}
        </motion.li>
    );
}

function TypingBubble({ reduceMotion }) {
    return (
        <li className="mt-3 flex items-start" aria-label="Support is typing">
            <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-border bg-muted px-4 py-3">
                {[0, 0.2, 0.4].map((delay) => (
                    <motion.span
                        key={delay}
                        className="size-1.5 rounded-full bg-muted-foreground"
                        animate={reduceMotion ? undefined : { opacity: [0.3, 1, 0.3] }}
                        transition={reduceMotion ? undefined : { repeat: Infinity, duration: 1, delay }}
                    />
                ))}
            </div>
        </li>
    );
}

/**
 * Messages grouped by day, with a separator for each day and the time on
 * every bubble (full date and time on hover and for screen readers).
 */
export default function ChatMessageList({ messages, isTyping = false, onRetry, now }) {
    const reduceMotion = useReducedMotion();
    const days = groupMessagesByDay(messages);

    return (
        <ol aria-live="polite" aria-relevant="additions" className="flex flex-col">
            {days.map((day) => (
                <Fragment key={day.key}>
                    <DaySeparator date={day.date} now={now} />
                    {day.messages.map((msg) => (
                        <MessageBubble key={msg.id} msg={msg} onRetry={onRetry} reduceMotion={reduceMotion} />
                    ))}
                </Fragment>
            ))}
            {isTyping && <TypingBubble reduceMotion={reduceMotion} />}
        </ol>
    );
}
