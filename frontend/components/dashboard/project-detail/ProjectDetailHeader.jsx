import { PriorityLabel, ProjectStatusBadge } from '@/components/admin/projects/ProjectBits';
import ProjectStageSteps from '@/components/dashboard/ProjectStageSteps';

/** Title, ID, status and priority, with the stage steps under them. */
export default function ProjectDetailHeader({ project }) {
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="font-mono text-xs text-muted-foreground">{project.id}</p>
                    <h1 className="mt-0.5 text-xl font-semibold text-foreground">{project.title}</h1>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <ProjectStatusBadge status={project.status} />
                    <PriorityLabel priority={project.priority} />
                </div>
            </div>
            <ProjectStageSteps stage={project.stage} />
        </div>
    );
}
