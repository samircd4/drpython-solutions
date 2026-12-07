import { CheckCircle2, Circle, Flag } from 'lucide-react';
import { EmptyState } from '@/components/admin/PageState';
import { ProgressMeter } from '@/components/admin/projects/ProjectBits';
import { cn } from '@/lib/utils';

/** Read-only milestones for the buyer. */
export default function ProjectMilestonesSection({ milestones = [] }) {
    const ordered = [...milestones].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
    if (ordered.length === 0) {
        return <EmptyState icon={Flag} title="No milestones yet" description="Your developer adds them as the work is planned." className="rounded-md border border-dashed border-border py-8" />;
    }
    return (
        <div className="space-y-4">
            <ProgressMeter project={{ milestones: ordered }} />
            <ol className="divide-y divide-border rounded-md border border-border" aria-label="Milestones">
                {ordered.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                        {m.done ? (
                            <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden />
                        ) : (
                            <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                        )}
                        <span className={cn('flex-1', m.done ? 'text-muted-foreground line-through' : 'text-foreground')}>{m.label}</span>
                        <span className="sr-only">{m.done ? 'done' : 'not done yet'}</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}
