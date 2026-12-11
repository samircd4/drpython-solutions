'use client';

import { format } from 'date-fns';
import Link from 'next/link';
import { Info, PanelRightClose, PanelRightOpen, Star } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import StatusBadge from '@/components/admin/StatusBadge';
import { useNow } from '@/hooks/useNow';
import { initials } from '@/lib/admin-inbox';
import { getFullMediaUrl } from '@/lib/api';
import { toDate } from '@/lib/chat-time';
import { deadlineDate, paidOfTotal } from '@/lib/project-meta';
import { centsToMoney } from '@/lib/utils/formatters';
import { cn } from '@/lib/utils';

/*
 * The info card beside a conversation.
 *   variant="client": staff looking at a client (projects created, spent, active, local time)
 *   variant="seller": staff looking at a seller (projects completed, earnings, active, local time)
 *   variant="team":   a client or seller looking at the team (their totals with us, team time)
 *   variant="visitor": staff looking at a website visitor (page, local time, country, email)
 *   variant="peer-member": a client or seller looking at the other side of a direct conversation
 *                     (rating or country, local time, and the orders between the two)
 * Data: GET /admin/communications/{id}/peer-stats/, GET /client/communications/team-stats/,
 * GET /{client|seller}/chat/threads/{id}/peer/,
 * or for a visitor the session row itself (kept live by the guest-watch socket).
 */

const money = (cents) => `$${centsToMoney(cents)}`;
const fullDate = (value) => {
    const d = toDate(value);
    return d ? format(d, 'd MMM yyyy, HH:mm') : '—';
};

/** The page a visitor is on, as a short link ("/services?x=1"). Only http(s) URLs are stored. */
function PageLink({ url }) {
    let label;
    try {
        const u = new URL(url);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '—';
        label = `${u.pathname}${u.search}` || '/';
    } catch {
        return '—';
    }
    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={url}
            className="cursor-pointer text-brand-ink underline-offset-4 hover:underline"
        >
            {label}
        </a>
    );
}

/** "Wed 14:32" in `timeZone`, plus its UTC offset ("GMT+6"). Null if the zone is unknown. */
export function formatLocalTime(now, timeZone) {
    if (!timeZone) return null;
    try {
        const time = new Intl.DateTimeFormat('en-GB', {
            timeZone,
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        }).format(now);
        const offset =
            new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
                .formatToParts(now)
                .find((p) => p.type === 'timeZoneName')?.value ?? '';
        return { time, offset };
    } catch {
        return null;
    }
}

/** A clock for another time zone that moves on each minute. */
export function LocalTime({ timeZone }) {
    const now = useNow();
    const local = formatLocalTime(now, timeZone);
    if (!local) return <span className="text-muted-foreground">Not set</span>;
    return (
        <span title={timeZone}>
            <span className="tabular-nums">{local.time}</span>
            {local.offset && <span className="ml-1.5 text-xs text-muted-foreground">{local.offset}</span>}
        </span>
    );
}

function StatRow({ label, children }) {
    return (
        <div className="flex items-baseline justify-between gap-3 py-2">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 truncate text-right text-sm font-medium text-foreground">{children}</dd>
        </div>
    );
}

/** The rows for each variant. `role` picks the block for the team card ('client' | 'seller'). */
function statRows(variant, data, role) {
    if (!data) return [];
    if (variant === 'visitor') {
        return [
            [
                'Visitor ID',
                <span key="id" title={String(data.id)} className="font-mono text-xs">
                    {String(data.id).slice(0, 8)}
                </span>,
            ],
            ['Current page', <PageLink key="p" url={data.page_url} />],
            ['Local time', <LocalTime key="t" timeZone={data.timezone || null} />],
            ['Country', data.country || '—'],
            ['Email', data.email || '—'],
            ['First seen', fullDate(data.created_at)],
            ['Last active', fullDate(data.updated_at)],
        ];
    }
    if (variant === 'client') {
        const c = data.client;
        if (!c) return [];
        return [
            ['Projects created', c.projects_created],
            ['Active orders', c.active_orders],
            ['Total spent', money(c.total_spent_cents)],
            ['Local time', <LocalTime key="t" timeZone={c.timezone} />],
            ['Country', c.country || '—'],
        ];
    }
    if (variant === 'seller') {
        const s = data.seller;
        if (!s) return [];
        return [
            ['Projects completed', s.projects_completed],
            ['Active orders', s.active_orders],
            ['Earnings', money(s.earnings_cents)],
            ['Local time', <LocalTime key="t" timeZone={s.timezone} />],
        ];
    }
    if (variant === 'peer-member') {
        const s = data.seller;
        const rows = [];
        if (s) {
            rows.push([
                'Rating',
                s.reviews_count > 0 ? (
                    <span key="r" className="inline-flex items-center gap-1">
                        <Star className="size-3.5 fill-current text-yellow-400" aria-hidden="true" />
                        {s.rating.toFixed(1)}
                        <span className="text-muted-foreground">({s.reviews_count})</span>
                    </span>
                ) : (
                    'No reviews yet'
                ),
            ]);
            if (s.level) rows.push(['Level', s.level]);
        } else {
            rows.push(['Country', data.country || '—']);
        }
        rows.push(['Local time', <LocalTime key="t" timeZone={data.timezone} />]);
        return rows;
    }
    // team
    const block = role === 'seller' ? data.seller : data.client;
    const rows = [['Team local time', <LocalTime key="t" timeZone={data.team_timezone} />]];
    if (!block) return rows;
    rows.push(['Projects completed', block.projects_completed], ['Active orders', block.active_orders]);
    if (role === 'seller') rows.push(['Your earnings', money(block.earnings_cents)]);
    else rows.push(['Paid to date', money(block.total_spent_cents)]);
    return rows;
}

/**
 * `person`: `{ name, avatar, subtitle, online }` for the top of the card.
 * `query`: the TanStack query holding the stats. `children`: links under the stats.
 */
export default function ChatInfoPanel({ variant, person, query, role = 'client', children, className }) {
    const data = query?.data;
    const rows = statRows(variant, data, role);
    const joined = toDate(data?.joined_at);

    return (
        <div className={cn('flex flex-col gap-4 p-4', className)}>
            <div className="flex flex-col items-center gap-2 pt-2 text-center">
                <div className="relative">
                    <Avatar className="size-16">
                        {person?.avatar && <AvatarImage src={getFullMediaUrl(person.avatar)} alt="" />}
                        <AvatarFallback className="bg-accent text-lg font-semibold text-accent-foreground">
                            {person?.fallbackIcon ?? initials(person?.name)}
                        </AvatarFallback>
                    </Avatar>
                    {person?.online != null && (
                        <span
                            className={cn(
                                'absolute right-0.5 bottom-0.5 size-3.5 rounded-full ring-2 ring-card',
                                person.online ? 'bg-emerald-500' : 'bg-muted-foreground/60',
                            )}
                            aria-hidden="true"
                        />
                    )}
                </div>
                <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{person?.name}</p>
                    {person?.subtitle && <p className="truncate text-sm text-muted-foreground">{person.subtitle}</p>}
                    {person?.online != null && (
                        <p className="text-xs text-muted-foreground">{person.online ? 'Online' : 'Offline'}</p>
                    )}
                </div>
            </div>

            <Separator />

            {query?.isPending ? (
                <div className="space-y-3" aria-busy="true" aria-label="Loading details">
                    {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-5 w-full" />
                    ))}
                </div>
            ) : query?.isError ? (
                <div className="space-y-2 text-sm">
                    <p className="text-destructive">Couldn&apos;t load these details.</p>
                    <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => query.refetch()}>
                        Try again
                    </Button>
                </div>
            ) : rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No project history yet.</p>
            ) : (
                <dl className="divide-y divide-border" data-testid="chat-info-stats">
                    {rows.map(([label, value]) => (
                        <StatRow key={label} label={label}>
                            {value}
                        </StatRow>
                    ))}
                    {joined && <StatRow label="Joined">{format(joined, 'd MMM yyyy')}</StatRow>}
                </dl>
            )}

            {variant === 'peer-member' && data && <PeerOrders orders={data.orders} />}

            {children}
        </div>
    );
}

function OrderItem({ order }) {
    const due = deadlineDate(order.deadline);
    return (
        <li>
            <Link
                href={`/dashboard/projects/${order.id}`}
                className="block cursor-pointer rounded-md border border-border p-2.5 outline-none transition-colors duration-150 hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
                <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium text-foreground">{order.title}</span>
                    <StatusBadge status={order.status} className="shrink-0" />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="tabular-nums">{paidOfTotal(order)}</span>
                    <span>{due ? `Due ${format(due, 'd MMM yyyy')}` : 'No deadline'}</span>
                </div>
            </Link>
        </li>
    );
}

/** The projects between the two people in a direct conversation: open ones first, then past. */
function PeerOrders({ orders }) {
    const active = orders?.active ?? [];
    const past = orders?.past ?? [];
    return (
        <section aria-labelledby="peer-orders-title" className="space-y-3">
            <Separator />
            <h3 id="peer-orders-title" className="text-sm font-semibold text-foreground">
                Orders together
            </h3>
            {active.length + past.length === 0 ? (
                <p className="text-sm text-muted-foreground">No orders between you yet.</p>
            ) : (
                [
                    ['Active', active],
                    ['Past', past],
                ].map(([label, list]) =>
                    list.length > 0 ? (
                        <div key={label} className="space-y-2">
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                {label} ({list.length})
                            </p>
                            <ul className="space-y-2">
                                {list.map((o) => (
                                    <OrderItem key={o.id} order={o} />
                                ))}
                            </ul>
                        </div>
                    ) : null,
                )
            )}
        </section>
    );
}

/** The header button that shows or hides the info card. */
export function InfoToggleButton({ open, onToggle, isWide }) {
    const Icon = !isWide ? Info : open ? PanelRightClose : PanelRightOpen;
    const label = open ? 'Hide details' : 'Show details';
    return (
        <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 cursor-pointer"
            onClick={onToggle}
            aria-label={label}
            aria-expanded={open}
            title={label}
        >
            <Icon />
        </Button>
    );
}

/**
 * Where the info card lives: a right-hand column from `xl` up, a sheet below it (opened from
 * the header button, so the chat layout never changes on small screens).
 */
export function ChatInfoSlot({ isWide, open, onOpenChange, title, children }) {
    if (isWide) {
        if (!open) return null;
        return (
            <aside
                aria-label={title}
                className="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-border bg-card"
            >
                {children}
            </aside>
        );
    }
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="right" className="w-[85vw] max-w-sm gap-0 overflow-y-auto p-0">
                <SheetHeader className="border-b border-border pr-14">
                    <SheetTitle>{title}</SheetTitle>
                    <SheetDescription className="sr-only">Details about this conversation</SheetDescription>
                </SheetHeader>
                {children}
            </SheetContent>
        </Sheet>
    );
}
