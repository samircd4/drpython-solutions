import { Check } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import StatusBadge from '@/components/admin/StatusBadge';
import { cn } from '@/lib/utils';
import { PRIORITY_DOT, STAGE_LABEL, STAGES, deadlineDate, deadlineLabel, statusLabel } from '@/lib/project-meta';

export function PriorityLabel({ priority, className }) {
    return (
        <span className={cn('inline-flex items-center gap-1.5 text-xs text-muted-foreground', className)}>
            <span aria-hidden className={cn('size-2 rounded-full', PRIORITY_DOT[priority] ?? PRIORITY_DOT.Low)} />
            {priority || 'Medium'}
            <span className="sr-only"> priority</span>
        </span>
    );
}

/** Lifecycle status. Active is the quiet default; needing approval asks for attention. */
export function ProjectStatusBadge({ status, className }) {
    const tone =
        { needs_approval: 'pending', active: 'info', on_hold: 'pending', delivered: 'success', completed: 'success', cancelled: 'danger' }[status] ??
        'neutral';
    return (
        <StatusBadge status={status} tone={tone} className={cn('normal-case', className)}>
            {statusLabel(status)}
        </StatusBadge>
    );
}

export function StageBadge({ stage, className }) {
    return (
        <StatusBadge status={stage} tone={stage === 'Complete' ? 'success' : 'neutral'} className={cn('normal-case', className)}>
            {STAGE_LABEL[stage] ?? stage}
        </StatusBadge>
    );
}

export function DeadlineText({ deadline, className }) {
    const d = deadlineLabel(deadline);
    if (!deadline) return <span className={cn('text-muted-foreground', className)}>No deadline</span>;
    const tone = { danger: 'text-red-400', pending: 'text-yellow-400', neutral: 'text-muted-foreground' }[d?.tone];
    return (
        <span className={cn('inline-flex flex-col', className)}>
            <span className="text-foreground tabular-nums">{deadlineDate(deadline)?.toLocaleDateString()}</span>
            {d && <span className={cn('text-xs', tone)}>{d.text}</span>}
        </span>
    );
}

/** Progress from milestones when there are any, else the project's own progress field. */
export function projectProgress(p) {
    if (p?.milestones_total) return Math.round((p.milestones_done / p.milestones_total) * 100);
    if (Array.isArray(p?.milestones) && p.milestones.length) {
        return Math.round((p.milestones.filter((m) => m.done).length / p.milestones.length) * 100);
    }
    return Math.max(0, Math.min(100, Number(p?.progress) || 0));
}

export function ProgressMeter({ project, className, showLabel = true }) {
    const value = projectProgress(project);
    const total = project?.milestones_total ?? project?.milestones?.length ?? 0;
    const done = project?.milestones_done ?? project?.milestones?.filter((m) => m.done).length ?? 0;
    return (
        <div className={cn('space-y-1', className)}>
            <Progress value={value} className="h-1.5" aria-label={`Progress ${value}%`} />
            {showLabel && (
                <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                    <span>{value}%</span>
                    {total > 0 && (
                        <span>
                            {done}/{total} milestones
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}

/** Pipeline stepper (Analysis → Complete). Purely visual; the stage is changed from the details card. */
export function StageStepper({ stage, className }) {
    const current = Math.max(0, STAGES.indexOf(stage));
    return (
        <ol className={cn('flex w-full items-center', className)} aria-label="Project stage">
            {STAGES.map((s, i) => {
                const done = i < current || stage === 'Complete';
                const active = i === current && stage !== 'Complete';
                return (
                    <li key={s} className="flex min-w-0 flex-1 items-center last:flex-none" aria-current={active ? 'step' : undefined}>
                        <div className="flex flex-col items-center gap-1.5">
                            <span
                                className={cn(
                                    'flex size-6 items-center justify-center rounded-full border text-xs font-medium tabular-nums',
                                    done && 'border-primary bg-primary text-primary-foreground',
                                    active && 'border-primary bg-primary/15 text-foreground ring-4 ring-primary/15',
                                    !done && !active && 'border-border bg-muted text-muted-foreground',
                                )}
                            >
                                {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
                            </span>
                            <span
                                className={cn(
                                    'hidden text-xs sm:block',
                                    active ? 'font-medium text-foreground' : 'text-muted-foreground',
                                )}
                            >
                                {STAGE_LABEL[s]}
                            </span>
                            <span className="sr-only">
                                {STAGE_LABEL[s]}: {done ? 'done' : active ? 'current stage' : 'not started'}
                            </span>
                        </div>
                        {i < STAGES.length - 1 && (
                            <span
                                aria-hidden
                                className={cn('mx-1 mb-0 h-px flex-1 sm:mb-5', i < current || stage === 'Complete' ? 'bg-primary' : 'bg-border')}
                            />
                        )}
                    </li>
                );
            })}
        </ol>
    );
}
