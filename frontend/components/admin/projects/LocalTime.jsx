'use client';

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Minutes the zone is ahead of UTC at `date` (negative when behind). */
function offsetMinutes(timeZone, date) {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        })
            .formatToParts(date)
            .map((p) => [p.type, p.value]),
    );
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    // Compare to the instant without its milliseconds, which the formatted parts don't carry.
    return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** "6h ahead of you", "2h 30m behind you", "same time as you". */
export function relativeToViewer(timeZone, date = new Date()) {
    const diff = offsetMinutes(timeZone, date) + date.getTimezoneOffset();
    if (diff === 0) return 'same time as you';
    const abs = Math.abs(diff);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `${h ? `${h}h` : ''}${h && m ? ' ' : ''}${m ? `${m}m` : ''} ${diff > 0 ? 'ahead of' : 'behind'} you`;
}

function isValidZone(timeZone) {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone });
        return true;
    } catch {
        return false;
    }
}

/** A person's current local time from their IANA timezone, refreshed every 30 seconds. */
export default function LocalTime({ timeZone, className }) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        if (!timeZone) return undefined;
        const t = setInterval(() => setNow(new Date()), 30_000);
        return () => clearInterval(t);
    }, [timeZone]);

    if (!timeZone || !isValidZone(timeZone)) {
        return (
            <p
                className={cn('flex items-center gap-2 text-sm text-muted-foreground', className)}
                title="Shown after they next open their dashboard"
            >
                <Clock className="size-4 shrink-0" aria-hidden />
                Local time not known yet
            </p>
        );
    }

    const time = new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(now);
    return (
        <p className={cn('flex items-center gap-2 text-sm text-muted-foreground', className)}>
            <Clock className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0">
                <span className="tabular-nums text-foreground">{time}</span> local time
                <span className="block truncate text-xs">
                    {timeZone.replace(/_/g, ' ')} · {relativeToViewer(timeZone, now)}
                </span>
            </span>
        </p>
    );
}
