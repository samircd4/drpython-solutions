'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Check, CheckCheck, FileText, Info, Loader2, Reply, RotateCw } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import MessageAttachment from '@/components/chat/MessageAttachment';
import { initials } from '@/lib/admin-inbox';
import { getFullMediaUrl } from '@/lib/api';
import { formatBytes } from '@/lib/chat-attachments';
import { replySnippet } from '@/lib/chat-messages';
import {
    formatDayLabel,
    formatFullDateTime,
    formatTime,
    groupMessagesByDay,
    toDate,
} from '@/lib/chat-time';
import { cn } from '@/lib/utils';

const HIGHLIGHT_MS = 1600;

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
                <CheckCheck className="size-3.5 text-brand-ink" aria-hidden="true" />
                <span className="sr-only">Read</span>
            </>
        );
    }
    return (
        <>
            <Check className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Sent</span>
        </>
    );
}

/** A small avatar beside a message. Decorative: the name is in the quote, header or sr text. */
function SenderAvatar({ person }) {
    const name = person?.name || '';
    return (
        <Avatar className="size-8 shrink-0" aria-hidden="true" data-testid="message-avatar">
            {person?.avatar && <AvatarImage src={getFullMediaUrl(person.avatar)} alt="" />}
            <AvatarFallback className="bg-accent text-[0.65rem] font-semibold text-accent-foreground">
                {person?.fallbackIcon ?? initials(name)}
            </AvatarFallback>
        </Avatar>
    );
}

/** The quoted message at the top of a reply. A button that jumps to it when it's loaded. */
function ReplyQuote({ replyTo, loaded, onJump }) {
    const body = (
        <>
            <span className="block truncate font-semibold text-foreground">{replyTo.senderName || 'Message'}</span>
            <span className="block truncate text-muted-foreground">{replySnippet(replyTo)}</span>
        </>
    );
    const base =
        'mb-1.5 block w-full min-w-0 rounded-md border-l-2 border-brand-ink bg-background/50 px-2.5 py-1.5 text-left text-xs';
    if (!loaded) {
        return (
            <div className={base}>
                <span className="sr-only">Replying to </span>
                {body}
            </div>
        );
    }
    return (
        <button
            type="button"
            onClick={() => onJump(replyTo.id)}
            className={cn(
                base,
                'cursor-pointer transition-colors hover:bg-background/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            )}
        >
            <span className="sr-only">Replying to (go to message): </span>
            {body}
        </button>
    );
}

function MessageRow({ msg, onRetry, onReply, onJump, loadedIds, highlighted, avatarFor, reduceMotion }) {
    const mine = msg.fromMe;
    const d = toDate(msg.timestamp);
    const failed = msg.status === 'failed';
    const person = avatarFor ? avatarFor(msg) : null;
    const canReply = Boolean(onReply) && !msg.status;

    return (
        <motion.li
            id={`msg-${msg.id}`}
            data-message-id={msg.id}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            className={cn(
                'group/msg flex items-end gap-2',
                mine && 'flex-row-reverse',
                msg.groupedWithPrev ? 'mt-1' : 'mt-3',
            )}
        >
            {person && <SenderAvatar person={person} />}

            <div className={cn('flex min-w-0 max-w-[85%] flex-col sm:max-w-[75%]', mine ? 'items-end' : 'items-start')}>
                <div
                    className={cn(
                        'min-w-0 max-w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed wrap-break-word transition-shadow duration-300',
                        mine
                            ? 'rounded-br-md border-border bg-accent text-accent-foreground'
                            : 'rounded-bl-md border-border bg-muted text-foreground',
                        msg.status === 'sending' && 'opacity-80',
                        failed && 'ring-2 ring-destructive/60',
                        highlighted && 'ring-2 ring-ring',
                    )}
                >
                    {msg.replyTo && (
                        <ReplyQuote replyTo={msg.replyTo} loaded={loadedIds.has(msg.replyTo.id)} onJump={onJump} />
                    )}
                    {msg.attachment && (
                        <MessageAttachment
                            url={msg.attachment}
                            name={msg.attachment_name}
                            size={msg.attachment_size}
                            tone="theirs"
                            className={msg.text ? 'mb-2' : undefined}
                        />
                    )}
                    {!msg.attachment && msg.status && msg.attachment_name && (
                        <div
                            className={cn(
                                'flex max-w-60 items-center gap-2 rounded-lg border border-border bg-background/50 px-3 py-2',
                                msg.text && 'mb-2',
                            )}
                        >
                            {msg.status === 'sending' ? (
                                <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
                            ) : (
                                <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            )}
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{msg.attachment_name}</span>
                                {msg.status === 'sending' && (
                                    <span className="block text-xs text-muted-foreground" data-testid="upload-progress">
                                        Uploading{msg.attachment_size != null ? ` ${formatBytes(msg.attachment_size)}` : ''}…
                                    </span>
                                )}
                            </span>
                        </div>
                    )}
                    {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                    <div className="mt-1 flex items-center justify-end gap-1 font-mono text-xs text-muted-foreground">
                        {msg.tag && (
                            <Badge variant="outline" className="mr-1 h-4 px-1.5 font-sans text-[10px] font-medium">
                                <span className="sr-only">Sent as </span>
                                {msg.tag}
                            </Badge>
                        )}
                        <time dateTime={d ? d.toISOString() : undefined} title={formatFullDateTime(d)}>
                            <span aria-hidden="true">{formatTime(d)}</span>
                            <span className="sr-only">{formatFullDateTime(d)}</span>
                        </time>
                        {(msg.showStatus ?? mine) && !failed && <MessageStatus msg={msg} />}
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
                                className="h-auto cursor-pointer p-0 text-xs"
                                onClick={() => onRetry(msg)}
                            >
                                <RotateCw className="size-3" aria-hidden="true" />
                                Retry
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {canReply && (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onReply(msg)}
                    aria-label={`Reply to ${msg.sender?.name ? `${msg.sender.name}: ` : ''}${replySnippet(msg).slice(0, 60)}`}
                    title="Reply"
                    className={cn(
                        'size-8 shrink-0 cursor-pointer self-center text-muted-foreground hover:text-foreground',
                        'opacity-0 transition-opacity group-hover/msg:opacity-100 group-focus-within/msg:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100',
                    )}
                >
                    <Reply className="size-4" aria-hidden="true" />
                </Button>
            )}
        </motion.li>
    );
}

/** A system notice as a centred line between messages (client↔seller conversations). */
function NoticeRow({ msg }) {
    const d = toDate(msg.timestamp);
    return (
        <li className="my-3 flex justify-center" data-message-id={msg.id}>
            <p className="flex max-w-[90%] items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-center text-xs text-muted-foreground">
                <Info className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{msg.text}</span>
                <time dateTime={d ? d.toISOString() : undefined} title={formatFullDateTime(d)} className="shrink-0 whitespace-nowrap font-mono">
                    · {formatTime(d)}
                </time>
            </p>
        </li>
    );
}

function TypingBubble({ reduceMotion, person, label }) {
    return (
        <li className="mt-3 flex items-end gap-2" aria-label={label}>
            {person && <SenderAvatar person={person} />}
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

/** Scroll the chat's own scroller (not the page) so `el` sits in the middle of it. */
function scrollToMessage(el, smooth) {
    const scroller = el.closest('[data-chat-scroll]');
    if (!scroller) {
        el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
        return;
    }
    const s = scroller.getBoundingClientRect();
    const t = el.getBoundingClientRect();
    const top = scroller.scrollTop + (t.top - s.top) - (s.height - t.height) / 2;
    scroller.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
}

/**
 * Messages grouped by day, with a separator for each day and the time on
 * every bubble (full date and time on hover and for screen readers).
 *
 * - `avatarFor(msg)` → `{ name, avatar, fallbackIcon? }` puts an avatar beside every row
 *   (leave it out for the compact public widget).
 * - `onReply(msg)` adds a Reply button to each sent message. A message that quotes another
 *   (`msg.replyTo`) shows the quote; clicking it scrolls to the original if it's loaded.
 * - `typingPerson` / `typingLabel` describe who is typing.
 * - `msg.tag` (optional) is a short label beside the time, e.g. the role a message was sent in.
 * - `msg.showStatus` (optional) overrides whether the sent/read ticks show; by default only on your own.
 * - `systemAsNotice` shows system messages (`msg.system`) as a centred notice line instead of a bubble.
 */
export default function ChatMessageList({
    messages,
    isTyping = false,
    onRetry,
    onReply,
    avatarFor,
    typingPerson,
    typingLabel = 'Support is typing',
    systemAsNotice = false,
    now,
}) {
    const reduceMotion = useReducedMotion();
    const days = groupMessagesByDay(messages);
    const loadedIds = new Set((messages || []).map((m) => m.id));
    const [highlightId, setHighlightId] = useState(null);
    const timer = useRef(null);

    useEffect(() => () => clearTimeout(timer.current), []);

    const jumpTo = (id) => {
        const el = document.getElementById(`msg-${id}`);
        if (!el) return;
        scrollToMessage(el, !reduceMotion);
        setHighlightId(id);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
    };

    return (
        <ol aria-live="polite" aria-relevant="additions" className="flex flex-col">
            {days.map((day) => (
                <Fragment key={day.key}>
                    <DaySeparator date={day.date} now={now} />
                    {day.messages.map((msg) =>
                        systemAsNotice && msg.system ? (
                            <NoticeRow key={msg.id} msg={msg} />
                        ) : (
                        <MessageRow
                            key={msg.id}
                            msg={msg}
                            onRetry={onRetry}
                            onReply={onReply}
                            onJump={jumpTo}
                            loadedIds={loadedIds}
                            highlighted={highlightId === msg.id}
                            avatarFor={avatarFor}
                            reduceMotion={reduceMotion}
                        />
                        ),
                    )}
                </Fragment>
            ))}
            {isTyping && (
                <TypingBubble
                    reduceMotion={reduceMotion}
                    person={avatarFor ? typingPerson ?? null : null}
                    label={typingLabel}
                />
            )}
        </ol>
    );
}
