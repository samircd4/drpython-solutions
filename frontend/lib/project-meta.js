// Project choices from backend/apps/projects/models.py. Keep the order: it is the pipeline order.
export const STAGES = ['Analysis', 'Architecture', 'Dev', 'QA', 'Complete'];
export const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
export const STATUSES = [
    { value: 'needs_approval', label: 'Needs approval' },
    { value: 'active', label: 'Active' },
    { value: 'on_hold', label: 'On hold' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
];
/** Statuses still in progress (apps/projects/services.py OPEN_STATUSES). */
export const OPEN_STATUSES = ['needs_approval', 'active', 'on_hold', 'delivered'];
export const isOpen = (project) => OPEN_STATUSES.includes(project?.status);

export const STAGE_LABEL = {
    Analysis: 'Analysis',
    Architecture: 'Architecture',
    Dev: 'Development',
    QA: 'QA',
    Complete: 'Complete',
};

// Priority dot colours (06-design §1: red critical, amber high, yellow medium, muted low).
export const PRIORITY_DOT = {
    Critical: 'bg-red-400',
    High: 'bg-orange-400',
    Medium: 'bg-yellow-400',
    Low: 'bg-muted-foreground/60',
};

export const statusLabel = (value) => STATUSES.find((s) => s.value === value)?.label ?? value ?? '—';
/** Completed or cancelled: hidden from the board by default, read-only for sellers. Staff can still move and reopen them. */
export const isLocked = (project) => ['completed', 'cancelled'].includes(project?.status);

/**
 * The server's lifecycle rules (apps/projects/services.py sync_stage_and_status), for optimistic updates:
 * Complete ⇔ completed; a completed card dragged out of Complete reopens as active; a completed
 * project reopened from the status menu goes back to QA.
 */
export function applyLifecycle(project, patch) {
    const next = { ...project, ...patch };
    const stageMoved = next.stage !== project.stage;
    const statusChanged = next.status !== project.status;
    if (next.status === 'completed' && statusChanged && next.stage !== 'Complete') next.stage = 'Complete';
    else if (next.stage === 'Complete' && stageMoved && next.status !== 'completed') next.status = 'completed';
    else if (project.status === 'completed' && next.status === 'completed' && stageMoved) next.status = 'active';
    else if (project.status === 'completed' && statusChanged && next.stage === 'Complete') next.stage = 'QA';
    return next;
}
/** "$900", or "$199.50" when there are cents (never "$199.5"). */
export const usd = (n) => {
    const value = Number(n || 0);
    const digits = Number.isInteger(value) ? 0 : 2;
    return `$${value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;
};
/** "$paid/$total" for a project (`paid_amount` comes from paid invoices, `value` is the budget). */
export const paidOfTotal = (project) => `${usd(project?.paid_amount)}/${usd(project?.value)}`;

export const PAYMENT_STATUSES = [
    { value: 'paid', label: 'Paid' },
    { value: 'partial', label: 'Partial' },
    { value: 'unpaid', label: 'Unpaid' },
];
/** 'paid' | 'partial' | 'unpaid' from `paid_amount` vs `value`; null when the project has no price yet. */
export function paymentStatus(project) {
    const total = Number(project?.value) || 0;
    if (total <= 0) return null;
    const paid = Number(project?.paid_amount) || 0;
    if (paid >= total) return 'paid';
    return paid > 0 ? 'partial' : 'unpaid';
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** "3 days" / "10 hours" / "25 minutes": the largest whole unit, at least 1. */
function span(ms) {
    if (ms >= DAY) return plural(Math.floor(ms / DAY), 'day');
    if (ms >= HOUR) return plural(Math.floor(ms / HOUR), 'hour');
    return plural(Math.max(1, Math.floor(ms / 60_000)), 'minute');
}

/**
 * The moment a date-only deadline ("2026-12-03") is due: the end of that day in the viewer's local
 * time (00:00 the next day). Use this everywhere a deadline is counted down. Never `new Date(deadline)`:
 * a bare date parses as midnight UTC, which is a different moment in every timezone. Null if invalid.
 */
export function deadlineMoment(deadline) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(deadline ?? '');
    if (!m) return null;
    const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1);
    return Number.isNaN(due.getTime()) ? null : due;
}

/** The deadline as a local calendar date (no UTC shift), for display. */
export const deadlineDate = (deadline) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(deadline ?? '');
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

/**
 * { text, tone } like "12 days left", "10 hours left", "3 days overdue"; null without a deadline.
 * Counts to deadlineMoment() (end of the deadline day, local time); under a day it shows hours, then minutes.
 */
export function deadlineLabel(deadline, now = new Date()) {
    const due = deadlineMoment(deadline);
    if (!due) return null;
    const ms = due - now;
    if (ms <= 0) return { text: `${span(-ms)} overdue`, tone: 'danger' };
    return { text: `${span(ms)} left`, tone: ms <= 7 * DAY ? 'pending' : 'neutral' };
}

export function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '—';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
    return `${(n / 1024 ** i).toFixed(i >= 2 ? 1 : 0)} ${units[i]}`;
}

/**
 * Live countdown pieces to deadlineMoment(): { days, hours, minutes, seconds, overdue }, null without a deadline.
 * Overdue projects count up from the deadline.
 */
export function countdownParts(deadline, now = new Date()) {
    const due = deadlineMoment(deadline);
    if (!due) return null;
    const diff = due - now;
    const total = Math.floor(Math.abs(diff) / 1000);
    return {
        days: Math.floor(total / 86400),
        hours: Math.floor((total % 86400) / 3600),
        minutes: Math.floor((total % 3600) / 60),
        seconds: total % 60,
        overdue: diff <= 0,
    };
}
