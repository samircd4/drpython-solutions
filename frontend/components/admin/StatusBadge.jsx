import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// 06-design §1 status mapping. Danger uses red-400 text: brand red on navy is ~3.4:1 (fails AA).
const TONES = {
    success: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    pending: 'border-yellow-500/20 bg-yellow-500/10 text-yellow-400',
    info: 'border-primary/25 bg-primary/10 text-foreground',
    danger: 'border-destructive/30 bg-destructive/10 text-red-400',
    neutral: 'border-border bg-muted text-muted-foreground',
};

// Lower-cased status / stage / priority → tone. Unknown values are neutral.
const STATUS_TONE = {
    // generic
    active: 'success',
    inactive: 'neutral',
    published: 'success',
    live: 'success',
    draft: 'neutral',
    // leads
    new: 'info',
    reviewed: 'pending',
    contacted: 'info',
    'quote sent': 'pending',
    converted: 'success',
    declined: 'danger',
    // billing
    paid: 'success',
    succeeded: 'success',
    accepted: 'success',
    sent: 'pending',
    unpaid: 'pending',
    partial: 'info',
    pending: 'pending',
    overdue: 'danger',
    void: 'danger',
    failed: 'danger',
    rejected: 'danger',
    refunded: 'neutral',
    cancelled: 'danger',
    canceled: 'danger',
    // projects
    completed: 'success',
    complete: 'success',
    on_hold: 'pending',
    needs_approval: 'pending',
    delivered: 'success',
    // priority
    critical: 'danger',
    high: 'pending',
    medium: 'info',
    low: 'neutral',
};

export function toneFor(status) {
    return STATUS_TONE[String(status ?? '').trim().toLowerCase()] ?? 'neutral';
}

/** Status, stage or priority pill. `tone` overrides the automatic mapping. */
export default function StatusBadge({ status, tone, children, className }) {
    const t = tone ?? toneFor(status);
    return (
        <Badge variant="outline" data-tone={t} className={cn('capitalize', TONES[t], className)}>
            {children ?? String(status ?? '—').replace(/_/g, ' ')}
        </Badge>
    );
}
