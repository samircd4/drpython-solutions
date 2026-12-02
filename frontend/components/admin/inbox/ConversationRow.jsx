'use client';

import { Check, CheckCheck, Globe, Trash2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import RowActions from '@/components/admin/RowActions';
import { getFullMediaUrl } from '@/lib/api';
import { displayName, formatRowTime, guestName, initials } from '@/lib/admin-inbox';
import { cn } from '@/lib/utils';

/** Name for any inbox row. */
export const rowName = (row, kind) => (kind === 'visitors' ? guestName(row) : displayName(row));

/** Can this conversation be deleted? Clients and sellers need a thread first. */
export const canDelete = (row, kind) => kind === 'visitors' || row.chat_thread_id != null;

/** Avatar with an online dot. Visitors get a globe instead of initials. */
export function PersonAvatar({ row, kind, online, className }) {
    const name = rowName(row, kind);
    return (
        // Decorative: the name always sits next to it, so screen readers skip the initials.
        <div className={cn('relative shrink-0', className)} aria-hidden>
            <Avatar className="size-10">
                {kind !== 'visitors' && row.avatar && <AvatarImage src={getFullMediaUrl(row.avatar)} alt="" />}
                <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                    {kind === 'visitors' ? <Globe className="size-4 text-muted-foreground" aria-hidden /> : initials(name)}
                </AvatarFallback>
            </Avatar>
            <span
                className={cn(
                    'absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-background',
                    online ? 'bg-emerald-500' : 'bg-muted-foreground/60',
                )}
                aria-hidden
            />
        </div>
    );
}

/** One conversation in the inbox list. The whole row opens it; the ⋯ menu holds Delete. */
export default function ConversationRow({ row, kind, active, now, onSelect, onDelete }) {
    const name = rowName(row, kind);
    const last = row.last_message;
    const lastIsMine = last && (kind === 'visitors' ? last.from_guest === false : last.from_client === false);
    // The open conversation is read as it arrives, so it never shows a count.
    const unread = active ? 0 : row.unread_count || 0;
    const time = formatRowTime(last?.timestamp, now);

    return (
        <li className={cn('relative flex items-center border-b border-border', active && 'bg-accent')}>
            {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" aria-hidden />}
            <button
                type="button"
                onClick={() => onSelect(row)}
                aria-current={active ? 'true' : undefined}
                className={cn(
                    'flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pr-2 pl-4 text-left transition-colors duration-150',
                    'hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
                )}
            >
                <PersonAvatar row={row} kind={kind} online={row.is_online} />
                <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                        <span className={cn('truncate text-sm text-foreground', unread ? 'font-semibold' : 'font-medium')}>
                            {name}
                        </span>
                        {time && <span className="shrink-0 text-xs text-muted-foreground">{time}</span>}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                        {row.is_typing ? (
                            <span className="truncate text-xs font-medium text-brand-ink">typing…</span>
                        ) : (
                            <>
                                {lastIsMine &&
                                    (last.is_read ? (
                                        <CheckCheck className="size-3.5 shrink-0 text-brand-ink" aria-label="Read" />
                                    ) : (
                                        <Check className="size-3.5 shrink-0 text-muted-foreground" aria-label="Sent" />
                                    ))}
                                <span
                                    className={cn(
                                        'truncate text-xs',
                                        unread ? 'text-foreground' : 'text-muted-foreground',
                                    )}
                                >
                                    {last ? last.text || 'Sent an attachment' : 'No messages yet'}
                                </span>
                            </>
                        )}
                        {unread > 0 && (
                            <Badge className="ml-auto h-5 min-w-5 shrink-0 rounded-full px-1.5 tabular-nums">
                                {unread > 99 ? '99+' : unread}
                                <span className="sr-only"> unread</span>
                            </Badge>
                        )}
                    </span>
                </span>
            </button>
            {onDelete && canDelete(row, kind) && (
                <div className="shrink-0 pr-2">
                    <RowActions label={`Actions for ${name}`}>
                        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(row)}>
                            <Trash2 />
                            Delete conversation
                        </DropdownMenuItem>
                    </RowActions>
                </div>
            )}
        </li>
    );
}
