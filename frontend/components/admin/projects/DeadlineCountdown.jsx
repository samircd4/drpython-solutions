'use client';

import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { cn } from '@/lib/utils';
import { countdownParts } from '@/lib/project-meta';

const pad = (n) => String(n).padStart(2, '0');

/** Ticking "3d 04h 12m 09s left" to the end of the deadline day; counts up in red once overdue. */
export default function DeadlineCountdown({ deadline, className }) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    const p = countdownParts(deadline, now);
    if (!p) return null;
    const soon = !p.overdue && p.days < 7;
    const tone = p.overdue ? 'border-red-500/30 bg-red-500/10 text-red-400' : soon ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400' : 'border-border bg-muted/40 text-foreground';
    const text = `${p.days}d ${pad(p.hours)}h ${pad(p.minutes)}m ${pad(p.seconds)}s`;

    return (
        <div className={cn('inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs', tone, className)}>
            <Timer className="size-3.5" aria-hidden />
            {/* Screen readers get the static label from DeadlineText; the ticking text is hidden from them. */}
            <span className="font-mono tabular-nums" aria-hidden>
                {text}
            </span>
            <span className="opacity-80" aria-hidden>
                {p.overdue ? 'overdue' : 'left'}
            </span>
        </div>
    );
}
