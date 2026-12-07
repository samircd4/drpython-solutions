'use client';

import Link from 'next/link';
import { Box, CalendarClock, ChevronRight, CircleDollarSign, FolderKanban, Plus, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import StatusBadge from '@/components/admin/StatusBadge';
import ProjectStageSteps from '@/components/dashboard/ProjectStageSteps';
import { useDashboardData } from '@/hooks/useDashboard';
import { projectStats } from '@/hooks/useDashboardProjects';
import { stageLabel } from '@/lib/project-stages';
import { valueToMoney } from '@/lib/utils/formatters';

/** "2026-12-31" (a DateField) → local date text, without the UTC shift `new Date(str)` gives. */
function formatDay(value) {
    if (!value) return null;
    const [y, m, d] = String(value).split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function StatCard({ icon: Icon, label, value, hint }) {
    return (
        <Card className="gap-0 py-4">
            <CardContent className="flex items-start justify-between gap-3 px-4">
                <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
                </div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                </span>
            </CardContent>
        </Card>
    );
}

function ProjectCard({ project }) {
    const milestones = project.milestones || [];
    const doneCount = milestones.filter((m) => m.done).length;
    const progress = Math.max(0, Math.min(100, Number(project.progress) || 0));
    const deadline = formatDay(project.deadline);
    const tags = project.tags || [];

    return (
        <Link
            href={`/dashboard/projects/${project.id}`}
            className="group block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
            <Card className="gap-4 py-4 transition-colors duration-150 group-hover:border-primary/40">
                <CardContent className="space-y-4 px-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="font-mono text-xs text-muted-foreground">{project.id}</p>
                            <h2 className="mt-0.5 text-base font-semibold text-foreground group-hover:text-primary">{project.title}</h2>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {project.status && <StatusBadge status={project.status} />}
                            {project.priority && (
                                <StatusBadge status={project.priority}>{project.priority} priority</StatusBadge>
                            )}
                        </div>
                    </div>

                    <ProjectStageSteps stage={project.stage} />

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">
                                Stage: <span className="text-foreground">{stageLabel(project.stage)}</span>
                            </span>
                            <span className="font-medium tabular-nums text-foreground">{progress}%</span>
                        </div>
                        <Progress value={progress} aria-label={`${project.title} progress`} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-3 text-sm">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                                <CircleDollarSign className="size-4" aria-hidden="true" />
                                <span className="tabular-nums text-foreground">${valueToMoney(project.value)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <CalendarClock className="size-4" aria-hidden="true" />
                                {deadline ? `Due ${deadline}` : 'No deadline'}
                            </span>
                            <span>
                                {milestones.length > 0
                                    ? `${doneCount} of ${milestones.length} milestones done`
                                    : 'No milestones yet'}
                            </span>
                        </div>
                        <span className="inline-flex items-center gap-1 font-medium text-primary">
                            View project <ChevronRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                        </span>
                    </div>

                    {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {tags.slice(0, 4).map((tag) => (
                                <Badge key={tag} variant="outline" className="font-normal text-muted-foreground">
                                    {tag}
                                </Badge>
                            ))}
                            {tags.length > 4 && (
                                <Badge variant="outline" className="font-normal text-muted-foreground">+{tags.length - 4}</Badge>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>
        </Link>
    );
}

function ProjectsSkeleton() {
    return (
        <div className="space-y-6" aria-busy="true">
            <span className="sr-only">Loading projects…</span>
            <div className="grid gap-4 sm:grid-cols-3">
                {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
            </div>
            {[0, 1].map((i) => <Skeleton key={i} className="h-52 rounded-xl" />)}
        </div>
    );
}

/** Client dashboard → Projects: totals and one card per project, linking to its detail page. */
export default function ProjectsTab() {
    const { projects, projectsLoading, projectsError, refetchProjects } = useDashboardData();
    const { totalInvestment, activeProjectsCount, deliverablesCount } = projectStats(projects);

    const startButton = (
        <Button asChild>
            <Link href="/start-project">
                <Plus /> Start a project
            </Link>
        </Button>
    );

    return (
        <div className="space-y-6">
            <PageHeader title="Projects" description="Where each of your projects stands, and what comes next." actions={startButton} />

            {projectsLoading ? (
                <ProjectsSkeleton />
            ) : projectsError ? (
                <ErrorState title="Could not load your projects" error={projectsError} onRetry={refetchProjects} />
            ) : (
                <>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <StatCard icon={CircleDollarSign} label="Total invested" value={`$${valueToMoney(totalInvestment)}`} hint="Across all your projects" />
                        <StatCard icon={Zap} label="Active projects" value={activeProjectsCount} hint="Not yet complete" />
                        <StatCard icon={Box} label="Files delivered" value={deliverablesCount} hint="In your vault" />
                    </div>

                    {projects.length === 0 ? (
                        <Card>
                            <EmptyState
                                icon={FolderKanban}
                                title="No projects yet"
                                description="Tell us what you need and we will reply with a proposal."
                            >
                                <div className="mt-2">{startButton}</div>
                            </EmptyState>
                        </Card>
                    ) : (
                        <ul className="space-y-4" aria-label="Your projects">
                            {projects.map((project) => (
                                <li key={project.id}>
                                    <ProjectCard project={project} />
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </div>
    );
}
