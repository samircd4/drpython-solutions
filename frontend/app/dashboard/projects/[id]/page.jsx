'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, FolderX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import MilestonesPanel from '@/components/admin/projects/MilestonesPanel';
import ProjectDetailHeader from '@/components/dashboard/project-detail/ProjectDetailHeader';
import ProjectBriefSection from '@/components/dashboard/project-detail/ProjectBriefSection';
import ProjectMilestonesSection from '@/components/dashboard/project-detail/ProjectMilestonesSection';
import ProjectTechStackSection from '@/components/dashboard/project-detail/ProjectTechStackSection';
import ProjectActivityLogSection from '@/components/dashboard/project-detail/ProjectActivityLogSection';
import ProjectCompleteDialog from '@/components/dashboard/project-detail/ProjectCompleteDialog';
import ProjectStatusPanel from '@/components/dashboard/project-detail/ProjectStatusPanel';
import SellerInvoiceDialog from '@/components/dashboard/project-detail/SellerInvoiceDialog';
import SellerProposalDialog from '@/components/dashboard/project-detail/SellerProposalDialog';
import ReviewSection from '@/components/dashboard/project-detail/ReviewSection';
import SellerReviewSection from '@/components/dashboard/project-detail/SellerReviewSection';
import ProjectDetailSidebar from '@/components/dashboard/project-detail/sidebar/ProjectDetailSidebar';
import useDashboard from '@/hooks/useDashboard';
import {
    sellerMilestoneHooks,
    useCancelProject,
    useCompleteProject,
    useProjectCheckoutReturn,
    useProjectDetail,
    viewerOf,
} from '@/hooks/useProjectDetail';
import { isLocked } from '@/lib/project-meta';

function BackLink() {
    return (
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit text-muted-foreground">
            <Link href="/dashboard/projects">
                <ArrowLeft />
                Projects
            </Link>
        </Button>
    );
}

function DetailSkeleton() {
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]" aria-busy="true" aria-label="Loading project">
            <div className="space-y-4">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-64 w-full" />
            </div>
            <div className="space-y-4">
                <Skeleton className="h-36 w-full" />
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-40 w-full" />
            </div>
        </div>
    );
}

function Section({ title, children }) {
    return (
        <Card className="gap-4">
            <CardHeader>
                <CardTitle className="text-sm">{title}</CardTitle>
            </CardHeader>
            <CardContent>{children}</CardContent>
        </Card>
    );
}

export default function ProjectDetailPage() {
    const { id } = useParams();
    const router = useRouter();
    const { loading, currentUser, activeRole } = useDashboard();
    const query = useProjectDetail(id, currentUser?.is_staff ? 'buyer' : activeRole, { enabled: Boolean(currentUser) });
    const project = query.data;
    const viewer = viewerOf({ currentUser, activeRole, project });
    // Back from Stripe after ordering a service: sync the payment, then show "Payment received".
    const checkout = useProjectCheckoutReturn(project?.id, query.refetch);

    const cancel = useCancelProject(id, viewer);
    const complete = useCompleteProject(id, viewer);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [completeOpen, setCompleteOpen] = useState(false);
    const [proposalOpen, setProposalOpen] = useState(false);
    const [invoiceOpen, setInvoiceOpen] = useState(false);

    let content;
    if (loading || !currentUser || query.isPending) {
        content = <DetailSkeleton />;
    } else if (query.isError) {
        content = [403, 404].includes(query.error?.status) ? (
            <EmptyState
                icon={FolderX}
                title="Project not found"
                description="It may have been removed, or it belongs to another account."
                className="rounded-xl border border-dashed border-border"
            >
                <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard/projects">Back to projects</Link>
                </Button>
            </EmptyState>
        ) : (
            <ErrorState title="Could not load this project" error={query.error} onRetry={() => query.refetch()} />
        );
    } else {
        const locked = isLocked(project);
        content = (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="min-w-0 space-y-4">
                    <ProjectStatusPanel project={project} viewer={viewer} checkout={checkout} />
                    <Card className="gap-4">
                        <CardContent className="space-y-6">
                            <ProjectDetailHeader project={project} />
                            <ProjectBriefSection description={project.description} />
                            <ProjectTechStackSection tags={project.tags} />
                        </CardContent>
                    </Card>

                    <Section title="Milestones">
                        {viewer === 'client' ? (
                            <ProjectMilestonesSection milestones={project.milestones} />
                        ) : (
                            <MilestonesPanel
                                project={project}
                                locked={locked}
                                hooks={viewer === 'seller' ? sellerMilestoneHooks : undefined}
                            />
                        )}
                    </Section>

                    {viewer === 'client' && (
                        <ReviewSection
                            projectId={project.id}
                            projectTitle={project.title}
                            projectStatus={project.status}
                            completionImageUrl={project.portfolio_image || project.completion_image_url || ''}
                        />
                    )}
                    {viewer === 'seller' && <SellerReviewSection projectId={project.id} projectStatus={project.status} />}

                    <Section title="Activity">
                        <ProjectActivityLogSection activities={project.activities} />
                    </Section>
                </div>

                <aside aria-label="Project details" className="space-y-4">
                    <ProjectDetailSidebar
                        project={project}
                        viewer={viewer}
                        locked={locked}
                        onAddInvoice={() => setInvoiceOpen(true)}
                        onAddProposal={() => setProposalOpen(true)}
                        onComplete={() => setCompleteOpen(true)}
                        onCancel={() => setCancelOpen(true)}
                    />
                </aside>

                <ConfirmDialog
                    open={cancelOpen}
                    onOpenChange={setCancelOpen}
                    title="Cancel this project?"
                    description="Its status becomes Cancelled and work on it stops. This can't be undone from here."
                    confirmLabel="Cancel project"
                    cancelLabel="Keep project"
                    pending={cancel.isPending}
                    onConfirm={() =>
                        cancel.mutate(undefined, {
                            onSuccess: () => {
                                setCancelOpen(false);
                                router.push('/dashboard/projects');
                            },
                        })
                    }
                />

                {(viewer === 'staff' || viewer === 'seller') && (
                    <ProjectCompleteDialog
                        deliver={viewer === 'seller'}
                        open={completeOpen}
                        onOpenChange={setCompleteOpen}
                        pending={complete.isPending}
                        onConfirm={(image) => complete.mutate(image, { onSuccess: () => setCompleteOpen(false) })}
                    />
                )}

                {viewer === 'seller' && (
                    <>
                        <SellerProposalDialog key={`proposal-${project.id}`} open={proposalOpen} onOpenChange={setProposalOpen} project={project} />
                        <SellerInvoiceDialog open={invoiceOpen} onOpenChange={setInvoiceOpen} project={project} />
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="flex-grow space-y-4 px-3 pb-3 lg:px-6 lg:pb-6">
            <BackLink />
            {content}
        </div>
    );
}
