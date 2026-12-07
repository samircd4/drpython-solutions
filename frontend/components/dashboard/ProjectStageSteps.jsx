import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PROJECT_STAGES, stageIndex, stageLabel } from '@/lib/project-stages';

/** Compact five-step stage indicator (Analysis → Complete). Labels show from `sm` up (screen readers always get them). */
export default function ProjectStageSteps({ stage, className }) {
    const current = stageIndex(stage);
    const done = stage === 'Complete';

    return (
        <ol aria-label="Project stage" className={cn('flex items-start', className)}>
            {PROJECT_STAGES.map((s, i) => {
                const passed = i < current || done;
                const isCurrent = i === current && !done;
                return (
                    <li key={s} className="flex min-w-0 flex-1 flex-col items-start gap-1.5 last:flex-none sm:last:flex-1">
                        <div className="flex w-full items-center">
                            <span
                                aria-hidden="true"
                                className={cn(
                                    'flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold',
                                    passed && 'border-primary bg-primary text-primary-foreground',
                                    isCurrent && 'border-primary bg-primary/15 text-primary',
                                    !passed && !isCurrent && 'border-border bg-muted text-muted-foreground',
                                )}
                            >
                                {passed ? <Check className="size-3" /> : i + 1}
                            </span>
                            {i < PROJECT_STAGES.length - 1 && (
                                <span aria-hidden="true" className={cn('mx-1 h-px flex-1', i < current || done ? 'bg-primary' : 'bg-border')} />
                            )}
                        </div>
                        <span
                            className={cn(
                                'sr-only truncate pr-2 text-xs sm:not-sr-only sm:block sm:w-full',
                                isCurrent ? 'font-medium text-foreground' : 'text-muted-foreground',
                            )}
                        >
                            {stageLabel(s)}
                            {isCurrent && <span className="sr-only"> (current stage)</span>}
                            {passed && <span className="sr-only"> (done)</span>}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
