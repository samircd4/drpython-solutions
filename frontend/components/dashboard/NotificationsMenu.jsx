'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, CircleCheck, FileText, Flag, MessageSquare, Receipt, Star, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { timeAgo } from '@/lib/time-ago';
import {
    useMarkAllNotificationsRead,
    useMarkNotificationRead,
    useNotificationList,
    useUnreadNotifications,
} from '@/hooks/useNotifications';

const KIND_ICON = {
    invoice_sent: Receipt,
    invoice_paid: Wallet,
    proposal_sent: FileText,
    proposal_responded: FileText,
    project_status: Flag,
    milestone_updated: CircleCheck,
    review_received: Star,
    chat_message: MessageSquare,
};

/** Bell menu in the client/seller header: the active role's notices, newest first. */
export default function NotificationsMenu({ role }) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const { unread } = useUnreadNotifications(role);
    const { notifications, isLoading, isError, refetch } = useNotificationList(role, { enabled: open });
    const markRead = useMarkNotificationRead(role);
    const markAll = useMarkAllNotificationsRead(role);

    const openNotice = (n) => {
        if (!n.is_read) markRead.mutate(n.id);
        if (n.link) router.push(n.link);
    };

    return (
        <DropdownMenu open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="relative size-9"
                    aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
                >
                    <Bell />
                    {unread > 0 && (
                        <Badge
                            aria-hidden
                            variant="destructive"
                            className="absolute -top-0.5 -right-0.5 h-4 min-w-4 rounded-full px-1 text-[10px] leading-none"
                        >
                            {unread > 9 ? '9+' : unread}
                        </Badge>
                    )}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1rem))] p-0">
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={unread === 0 || markAll.isPending}
                        onClick={(e) => {
                            e.preventDefault();
                            markAll.mutate();
                        }}
                    >
                        <CheckCheck />
                        Mark all read
                    </Button>
                </div>
                <DropdownMenuSeparator className="my-0" />

                {isLoading ? (
                    <div className="space-y-3 p-3" aria-busy="true">
                        {[0, 1, 2].map((i) => (
                            <div key={i} className="flex gap-3">
                                <Skeleton className="size-8 rounded-full" />
                                <div className="flex-1 space-y-1.5">
                                    <Skeleton className="h-3.5 w-3/4" />
                                    <Skeleton className="h-3 w-1/2" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : isError ? (
                    <div className="space-y-2 px-3 py-6 text-center text-sm text-muted-foreground">
                        <p>Notifications couldn&apos;t load.</p>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                                e.preventDefault();
                                refetch();
                            }}
                        >
                            Try again
                        </Button>
                    </div>
                ) : notifications.length === 0 ? (
                    <p className="px-3 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
                ) : (
                    <ScrollArea className="max-h-96">
                        <div className="p-1">
                            {notifications.map((n) => {
                                const Icon = KIND_ICON[n.kind] ?? Bell;
                                return (
                                    <DropdownMenuItem
                                        key={n.id}
                                        onSelect={() => openNotice(n)}
                                        className="cursor-pointer items-start gap-3 py-2"
                                    >
                                        <span
                                            className={cn(
                                                'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted',
                                                !n.is_read && 'bg-primary/15 text-primary',
                                            )}
                                        >
                                            <Icon className="size-4" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className={cn('block text-sm', n.is_read ? 'text-muted-foreground' : 'font-semibold')}>{n.title}</span>
                                            {n.body && (
                                                <span className="block text-xs text-muted-foreground line-clamp-2">{n.body}</span>
                                            )}
                                            <span className="mt-0.5 block text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</span>
                                        </span>
                                        {!n.is_read && (
                                            <span className="mt-2 size-2 shrink-0 rounded-full bg-primary">
                                                <span className="sr-only">Unread</span>
                                            </span>
                                        )}
                                    </DropdownMenuItem>
                                );
                            })}
                        </div>
                    </ScrollArea>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
