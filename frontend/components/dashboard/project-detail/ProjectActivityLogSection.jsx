import { Activity } from 'lucide-react';
import { EmptyState } from '@/components/admin/PageState';

/** Newest-first activity on the project (staff notes are filtered out by the API for non-staff, R19). */
export default function ProjectActivityLogSection({ activities = [] }) {
    if (activities.length === 0) return <EmptyState icon={Activity} title="No activity yet" className="py-6" />;
    return (
        <ol className="max-h-80 space-y-3 overflow-y-auto border-l border-border pr-2 pl-4" aria-label="Activity">
            {activities.map((log) => (
                <li key={log.id} className="relative">
                    <span aria-hidden className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-primary" />
                    <p className="text-sm text-foreground">{log.action_text}</p>
                    <time className="text-xs text-muted-foreground" dateTime={log.timestamp}>
                        {log.timestamp ? new Date(log.timestamp).toLocaleString() : 'Recently'}
                    </time>
                </li>
            ))}
        </ol>
    );
}
