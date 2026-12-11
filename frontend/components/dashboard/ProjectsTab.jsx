'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Box, ChevronRight, CircleDollarSign, FolderKanban, Plus, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import StatusBadge from '@/components/admin/StatusBadge';
import StatCard from '@/components/dashboard/StatCard';
import { useDashboardData } from '@/hooks/useDashboard';
import { projectStats } from '@/hooks/useDashboardProjects';
import {
    PAYMENT_STATUSES,
    STATUSES,
    deadlineDate,
    isOpen,
    paidOfTotal,
    paymentStatus,
    usd,
} from '@/lib/project-meta';

const PAYMENT_LABEL = Object.fromEntries(PAYMENT_STATUSES.map((s) => [s.value, s.label]));

const formatDue = (deadline) =>
    deadlineDate(deadline)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) ?? null;

const projectHref = (p) => `/dashboard/projects/${p.id}`;

const dash = <span className="text-muted-foreground">—</span>;

function PaymentBadge({ value }) {
    return value ? <StatusBadge status={value}>{PAYMENT_LABEL[value]}</StatusBadge> : dash;
}

/** Client dashboard → Projects: totals, then every project in a searchable, filterable table. */
export default function ProjectsTab() {
    const { projects, projectsLoading, projectsError, refetchProjects } = useDashboardData();
    const { totalInvestment, deliverablesCount } = projectStats(projects);
    const totalPaid = projects.reduce((sum, p) => sum + Number(p.paid_amount || 0), 0);
    const activeCount = projects.filter(isOpen).length;

    const rows = useMemo(
        () =>
            projects.map((p) => ({
                ...p,
                // The dashboard loads projects through the detail serializer (assigned_to_name).
                sellerName: p.seller_name || p.assigned_to_name || '',
                sellerLabel: p.seller_name || p.assigned_to_name || 'Not assigned yet',
                payment: paymentStatus(p) ?? '',
                paidTime: Number(p.paid_amount) || 0,
                progressValue: Math.max(0, Math.min(100, Number(p.progress) || 0)),
                dueTime: deadlineDate(p.deadline)?.getTime(), // undefined sorts last (sortUndefined)
            })),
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
                                href={projectHref(p)}
                                className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                            >
                                {p.title}
                            </Link>
                            <div className="font-mono text-xs text-muted-foreground">{p.id}</div>
                            {/* Below sm the other columns are hidden: the essentials go under the title. */}
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:hidden">
                                <StatusBadge status={p.status || 'active'} />
                                {p.payment && <PaymentBadge value={p.payment} />}
                                <span className="tabular-nums text-foreground">{paidOfTotal(p)}</span>
                                <span>{p.sellerLabel}</span>
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: 'sellerLabel',
                header: ({ column }) => <SortHeader column={column}>Seller</SortHeader>,
                meta: { className: 'hidden md:table-cell' },
                cell: ({ row }) =>
                    row.original.sellerName || <span className="text-muted-foreground">Not assigned yet</span>,
            },
            {
                accessorKey: 'status',
                header: 'Status',
                filterFn: 'equalsString',
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) => <StatusBadge status={getValue() || 'active'} />,
            },
            {
                accessorKey: 'payment',
                header: 'Payment',
                filterFn: 'equalsString',
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) => <PaymentBadge value={getValue()} />,
            },
            {
                accessorKey: 'paidTime',
                header: ({ column }) => <SortHeader column={column}>Paid / total</SortHeader>,
                meta: { className: 'hidden sm:table-cell whitespace-nowrap tabular-nums' },
                cell: ({ row }) => paidOfTotal(row.original),
            },
            {
                accessorKey: 'progressValue',
                header: ({ column }) => <SortHeader column={column}>Progress</SortHeader>,
                meta: { className: 'hidden lg:table-cell w-36' },
                cell: ({ row }) => {
                    const p = row.original;
                    return (
                        <div className="flex items-center gap-2">
                            <Progress value={p.progressValue} aria-label={`${p.title} progress`} />
                            <span className="w-9 text-right text-xs tabular-nums text-foreground">{p.progressValue}%</span>
                        </div>
                    );
                },
            },
            {
                accessorKey: 'dueTime',
                header: ({ column }) => <SortHeader column={column}>Due</SortHeader>,
                sortUndefined: 'last',
                meta: { className: 'hidden md:table-cell whitespace-nowrap' },
                cell: ({ row }) => formatDue(row.original.deadline) ?? dash,
            },
            {
                id: 'open',
                header: () => <span className="sr-only">Open</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => (
                    <Link
                        href={projectHref(row.original)}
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

    const startButton = (
        <Button asChild>
            <Link href="/start-project">
                <Plus /> Start a project
            </Link>
        </Button>
    );

    return (
        <div className="space-y-6">
            <PageHeader title="Projects" description="Where each of your projects stands, and what you have paid." actions={startButton} />

            {projectsError ? (
                <ErrorState title="Could not load your projects" error={projectsError} onRetry={refetchProjects} />
            ) : (
                <>
                    {!projectsLoading && (
                        <div className="grid gap-4 sm:grid-cols-3">
                            <StatCard
                                icon={CircleDollarSign}
                                label="Paid so far"
                                value={usd(totalPaid)}
                                hint={`Of ${usd(totalInvestment)} across all your projects`}
                            />
                            <StatCard icon={Zap} label="Open projects" value={activeCount} hint="Waiting, in progress or delivered" />
                            <StatCard icon={Box} label="Files delivered" value={deliverablesCount} hint="In your vault" />
                        </div>
                    )}

                    <DataTable
                        columns={columns}
                        data={rows}
                        isLoading={projectsLoading}
                        searchKeys={['title', 'id', 'sellerLabel']}
                        searchPlaceholder="Search projects…"
                        filters={[
                            { columnId: 'status', label: 'Statuses', options: STATUSES },
                            { columnId: 'payment', label: 'Payments', options: PAYMENT_STATUSES },
                        ]}
                        rowHref={projectHref}
                        initialSorting={[{ id: 'dueTime', desc: false }]}
                        noResults="No projects match this search or these filters."
                        empty={
                            <EmptyState
                                icon={FolderKanban}
                                title="No projects yet"
                                description="Tell us what you need and we will reply with a proposal."
                            >
                                <div className="mt-2">{startButton}</div>
                            </EmptyState>
                        }
                        getRowId={(row) => String(row.id)}
                    />
                </>
            )}
        </div>
    );
}
