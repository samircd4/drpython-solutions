import { CheckCircle2, CircleSlash } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import DeadlineCountdown from '@/components/admin/projects/DeadlineCountdown';
import { DeadlineText } from '@/components/admin/projects/ProjectBits';
import { isOpen } from '@/lib/project-meta';

/** The due date, with a live countdown while the project is open. */
export default function DeadlineCard({ project }) {
    const open = isOpen(project);
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Deadline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
                <DeadlineText deadline={project.deadline} className="flex" />
                {open && project.deadline && <DeadlineCountdown deadline={project.deadline} />}
                {project.status === 'completed' && (
                    <p className="flex items-center gap-2 text-muted-foreground">
                        <CheckCircle2 className="size-4 text-primary" aria-hidden />
                        Delivered
                    </p>
                )}
                {project.status === 'cancelled' && (
                    <p className="flex items-center gap-2 text-muted-foreground">
                        <CircleSlash className="size-4" aria-hidden />
                        Cancelled
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
