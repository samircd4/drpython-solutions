import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PriorityLabel, ProgressMeter } from '@/components/admin/projects/ProjectBits';
import { stageLabel } from '@/lib/project-stages';

/** Progress (from milestones when there are any), stage and priority. */
export default function ProgressCard({ project }) {
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Progress</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                <ProgressMeter project={project} />
                <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                        <dt className="text-xs text-muted-foreground">Stage</dt>
                        <dd className="text-foreground">{stageLabel(project.stage)}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Priority</dt>
                        <dd>
                            <PriorityLabel priority={project.priority} className="text-sm text-foreground" />
                        </dd>
                    </div>
                </dl>
            </CardContent>
        </Card>
    );
}
