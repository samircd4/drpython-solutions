'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Ban, CheckCircle2, FolderSearch, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import ActivityPanel from '@/components/admin/projects/ActivityPanel';
import AdminApprovalCard from '@/components/admin/projects/AdminApprovalCard';
import BillingPanel from '@/components/admin/projects/BillingPanel';
import EditProjectDialog from '@/components/admin/projects/EditProjectDialog';
import FilesPanel from '@/components/admin/projects/FilesPanel';
import MilestonesPanel from '@/components/admin/projects/MilestonesPanel';
import CollapsibleCard from '@/components/admin/projects/CollapsibleCard';
import ProjectAside from '@/components/admin/projects/ProjectAside';
import ProjectReviewsCard from '@/components/admin/projects/ProjectReviewsCard';
import ProposalsPanel from '@/components/admin/projects/ProposalsPanel';
import { PriorityLabel, ProjectStatusBadge, StageStepper } from '@/components/admin/projects/ProjectBits';
import { useAdminProject, useProjectStatus } from '@/hooks/useAdminProjects';
import { isLocked, isOpen } from '@/lib/project-meta';

function BackLink() {
    return (
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
            <Link href="/admin/projects">
                <ArrowLeft />
                Projects
            </Link>
        </Button>
    );
}

function DetailSkeleton() {
    return (
        <div className="space-y-6" aria-busy="true" aria-label="Loading project">
            <div className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-7 w-2/3" />
            </div>
            <Skeleton className="h-16 w-full" />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="space-y-4">
                    <Skeleton className="h-32 w-full" />
                    <Skeleton className="h-64 w-full" />
                </div>
                <div className="space-y-4">
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-32 w-full" />
                </div>
            </div>
        </div>
    );
}

function Count({ n }) {
    if (!n) return null;
    return <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{n}</span>;
}

export default function AdminProjectDetailPage() {
    const { id } = useParams();
    const { data: project, isPending, isError, error, refetch } = useAdminProject(id);
    const status = useProjectStatus(id);
    const [editing, setEditing] = useState(false);
    const [confirm, setConfirm] = useState(null); // 'complete' | 'cancel' | null

    if (isPending) return <DetailSkeleton />;

    if (isError) {
        if (error?.status === 404) {
            return (
                <div className="space-y-4">
                    <BackLink />
                    <EmptyState icon={FolderSearch} title="Project not found" description={`There is no project with the ID ${id}.`}>
                        <Button asChild variant="outline" size="sm" className="mt-2">
                            <Link href="/admin/projects">Back to projects</Link>
                        </Button>
                    </EmptyState>
                </div>
            );
        }
        return (
            <div className="space-y-4">
                <BackLink />
                <ErrorState title="Could not load this project" error={error} onRetry={refetch} />
            </div>
        );
    }

    const locked = isLocked(project);
    const open = isOpen(project);
    const milestones = project.milestones ?? [];
    const doneCount = milestones.filter((m) => m.done).length;
    const runStatus = (action) => status.mutate(action, { onSuccess: () => setConfirm(null) });

    return (
        <div className="space-y-6">
            <div className="space-y-3">
                <BackLink />
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span className="font-mono">{project.id}</span>
                            <ProjectStatusBadge status={project.status} />
                            <PriorityLabel priority={project.priority} />
                        </div>
                        <h1 className="text-xl font-semibold text-foreground text-balance">{project.title}</h1>
                        {project.client_name && <p className="text-sm text-muted-foreground">for {project.client_name}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {!locked && (
                            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                                <Pencil />
                                Edit
                            </Button>
                        )}
                        {open && (
                            <>
                                <Button size="sm" onClick={() => setConfirm('complete')}>
                                    <CheckCircle2 />
                                    Mark complete
                                </Button>
                                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirm('cancel')}>
                                    <Ban />
                                    Cancel project
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {project.status === 'needs_approval' && <AdminApprovalCard project={project} />}

            <Card className="py-4">
                <CardContent>
                    <StageStepper stage={project.stage} />
                </CardContent>
            </Card>

            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="min-w-0 space-y-6">
                    <CollapsibleCard title="Project Brief">
                        <div className="space-y-3">
                            {project.description ? (
                                <p className="whitespace-pre-line text-sm text-foreground/90">{project.description}</p>
                            ) : (
                                <p className="text-sm text-muted-foreground">No brief yet.</p>
                            )}
                            {project.tags?.length > 0 && (
                                <ul className="flex flex-wrap gap-1.5" aria-label="Tech tags">
                                    {project.tags.map((t) => (
                                        <li key={t}>
                                            <Badge variant="secondary">{t}</Badge>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </CollapsibleCard>

                    {locked && (
                        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                            This project is {project.status}. Milestones, files and billing are read-only until you set it back to Active.
                        </p>
                    )}

                    <CollapsibleCard title="Workspace">
                            <Tabs defaultValue="milestones" className="gap-4">
                                {/* Five tabs with counts don't fit at 360px: the bar scrolls inside its own box. */}
                                <div className="-mx-1 overflow-x-auto px-1 pb-1">
                                <TabsList className="w-max min-w-full sm:min-w-0">
                                    <TabsTrigger value="milestones">
                                        Milestones
                                        {milestones.length > 0 && (
                                            <span className="text-xs tabular-nums text-muted-foreground">
                                                {doneCount}/{milestones.length}
                                            </span>
                                        )}
                                    </TabsTrigger>
                                    <TabsTrigger value="files">
                                        Files <Count n={project.files?.length} />
                                    </TabsTrigger>
                                    <TabsTrigger value="billing">
                                        Billing <Count n={project.invoices?.length} />
                                    </TabsTrigger>
                                    <TabsTrigger value="proposals">
                                        Proposals <Count n={project.proposals?.length} />
                                    </TabsTrigger>
                                    <TabsTrigger value="activity">Activity</TabsTrigger>
                                </TabsList>
                                </div>
                                <TabsContent value="milestones">
                                    <MilestonesPanel project={project} locked={locked} />
                                </TabsContent>
                                <TabsContent value="files">
                                    <FilesPanel project={project} locked={locked} />
                                </TabsContent>
                                <TabsContent value="billing">
                                    <BillingPanel project={project} locked={locked} />
                                </TabsContent>
                                <TabsContent value="proposals">
                                    <ProposalsPanel project={project} locked={locked} />
                                </TabsContent>
                                <TabsContent value="activity">
                                    <ActivityPanel project={project} />
                                </TabsContent>
                            </Tabs>
                    </CollapsibleCard>

                    <ProjectReviewsCard project={project} />
                </div>

                <aside className="lg:sticky lg:top-20" aria-label="Project details">
                    <ProjectAside project={project} locked={locked} />
                </aside>
            </div>

            <EditProjectDialog project={project} open={editing} onOpenChange={setEditing} />
            <ConfirmDialog
                open={confirm === 'complete'}
                onOpenChange={(o) => !o && setConfirm(null)}
                title="Mark this project complete?"
                description="It moves to the Complete column, the client gets a chat message saying it is done, and they can leave a review. You can reopen it later from the Status menu."
                confirmLabel="Mark complete"
                destructive={false}
                pending={status.isPending}
                onConfirm={() => runStatus('complete')}
            />
            <ConfirmDialog
                open={confirm === 'cancel'}
                onOpenChange={(o) => !o && setConfirm(null)}
                title="Cancel this project?"
                description="Milestones, files and billing become read-only. You can reopen it later from the Status menu."
                confirmLabel="Cancel project"
                pending={status.isPending}
                onConfirm={() => runStatus('cancel')}
            />
        </div>
    );
}
