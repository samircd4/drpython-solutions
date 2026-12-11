'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Briefcase, ChevronRight, Inbox } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import StatusBadge from '@/components/admin/StatusBadge';
import SellerEarningsCard from '@/components/dashboard/SellerEarningsCard';
import { useDashboardData } from '@/hooks/useDashboard';
import { STATUSES, deadlineDate } from '@/lib/project-meta';
import { stageLabel } from '@/lib/project-stages';

const formatDue = (deadline) =>
    deadlineDate(deadline)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) ?? null;

/** New paid orders the seller still has to accept or decline. */
function AwaitingApproval({ projects }) {
    const waiting = projects.filter((p) => p.status === 'needs_approval');
    if (!waiting.length) return null;
    return (
        <Alert>
            <Inbox className="size-4" aria-hidden="true" />
            <AlertTitle>
                {waiting.length === 1 ? '1 new order needs your approval' : `${waiting.length} new orders need your approval`}
            </AlertTitle>
            <AlertDescription>
                <p>Open an order to read the brief, then approve it to start work or decline it with a reason.</p>
                <ul className="mt-2 space-y-1">
                    {waiting.map((p) => (
                        <li key={p.id}>
                            <Link
                                href={`/dashboard/projects/${p.id}`}
                                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                            >
                                {p.title}
                            </Link>{' '}
                            <span className="font-mono text-xs">{p.id}</span>
                        </li>
                    ))}
                </ul>
            </AlertDescription>
        </Alert>
    );
}

/** Seller dashboard → Projects: earnings, then every assigned project in a table. */
export default function SellerProjectsTab() {
    const { projects, projectsLoading, projectsError, refetchProjects } = useDashboardData();

    const rows = useMemo(
        () =>
            projects.map((p) => {
                const milestones = p.milestones || [];
                return {
                    ...p,
                    clientLabel: p.client_name || p.client_profile?.company_name || '—',
                    progressValue: Math.max(0, Math.min(100, Number(p.progress) || 0)),
                    milestonesDone: milestones.filter((m) => m.done).length,
                    milestonesTotal: milestones.length,
                    dueTime: deadlineDate(p.deadline)?.getTime(), // undefined sorts last (sortUndefined)
                };
            }),
        [projects],
    );

    const columns = useMemo(
        () => [
            {
                accessorKey: 'title',
                header: ({ column }) => <SortHeader column={column}>Project</SortHeader>,
                meta: { className: 'whitespace-normal' },
                cell: ({ row }) => {
                    const p = row.original;
                    return (
                        <div className="min-w-0">
                            <Link
                                href={`/dashboard/projects/${p.id}`}
                                className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                            >
                                {p.title}
                            </Link>
                            <div className="font-mono text-xs text-muted-foreground">{p.id}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:hidden">
                                <StatusBadge status={p.status || 'active'} />
                                {p.clientLabel}
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: 'clientLabel',
                header: ({ column }) => <SortHeader column={column}>Client</SortHeader>,
                meta: { className: 'hidden sm:table-cell' },
            },
            {
                accessorKey: 'stage',
                header: 'Stage',
                meta: { className: 'hidden md:table-cell' },
                cell: ({ getValue }) => <span className="text-foreground">{stageLabel(getValue())}</span>,
            },
            {
                accessorKey: 'status',
                header: 'Status',
                filterFn: 'equalsString',
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) => <StatusBadge status={getValue() || 'active'} />,
            },
            {
                accessorKey: 'progressValue',
                header: ({ column }) => <SortHeader column={column}>Progress</SortHeader>,
                meta: { className: 'hidden lg:table-cell w-44' },
                cell: ({ row }) => {
                    const p = row.original;
                    return (
                        <div className="space-y-1">
                            <div className="flex justify-between text-xs text-muted-foreground">
                                <span>
                                    {p.milestonesTotal > 0 ? `${p.milestonesDone}/${p.milestonesTotal} milestones` : 'No milestones'}
                                </span>
                                <span className="tabular-nums text-foreground">{p.progressValue}%</span>
                            </div>
                            <Progress value={p.progressValue} aria-label={`${p.title} progress`} />
                        </div>
                    );
                },
            },
            {
                accessorKey: 'dueTime',
                header: ({ column }) => <SortHeader column={column}>Due</SortHeader>,
                sortUndefined: 'last',
                meta: { className: 'hidden md:table-cell whitespace-nowrap' },
                cell: ({ row }) => formatDue(row.original.deadline) ?? <span className="text-muted-foreground">—</span>,
            },
            {
                id: 'open',
                header: () => <span className="sr-only">Open</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => (
                    <Link
                        href={`/dashboard/projects/${row.original.id}`}
                        aria-label={`Open ${row.original.title}`}
                        className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                        <ChevronRight className="size-4" aria-hidden="true" />
                    </Link>
                ),
            },
        ],
        [],
    );

    return (
        <div className="space-y-6">
            <PageHeader
                title="Active orders"
                description="Projects assigned to you. Open one to manage milestones, files, proposals and invoices."
            />

            <AwaitingApproval projects={projects} />

            <SellerEarningsCard />

            {projectsError ? (
                <ErrorState title="Could not load your projects" error={projectsError} onRetry={refetchProjects} />
            ) : (
                <DataTable
                    columns={columns}
                    data={rows}
                    isLoading={projectsLoading}
                    searchKeys={['title', 'id', 'clientLabel']}
                    searchPlaceholder="Search projects…"
                    filter={{ columnId: 'status', label: 'Statuses', options: STATUSES }}
                    initialSorting={[{ id: 'dueTime', desc: false }]}
                    noResults="No projects match this search or status."
                    empty={
                        <EmptyState
                            icon={Briefcase}
                            title="No projects assigned yet"
                            description="Projects show up here once an admin assigns one to you."
                        />
                    }
                    getRowId={(row) => String(row.id)}
                />
            )}
        </div>
    );
}
