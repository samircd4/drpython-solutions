'use client';

import { Activity, Briefcase, CheckCircle2, Clock, DollarSign, Users, Zap } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import RevenueChart from '@/components/admin/RevenueChart';
import ProjectStatusChart from '@/components/admin/ProjectStatusChart';
import ClientAcquisitionChart from '@/components/admin/ClientAcquisitionChart';
import ClientMap from '@/components/admin/ClientMap';
import { useAdminActivity, useAdminStats } from '@/hooks/useAdminStats';

const usd = (n) => `$${Number(n || 0).toLocaleString()}`;

function StatCard({ label, value, hint, icon: Icon }) {
    return (
        <Card className="gap-2 py-4">
            <CardHeader className="px-4">
                <CardDescription className="flex items-center justify-between gap-2">
                    {label}
                    <Icon className="size-4 text-muted-foreground" aria-hidden />
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">{value}</CardTitle>
            </CardHeader>
            {hint && <CardContent className="px-4 text-xs text-muted-foreground">{hint}</CardContent>}
        </Card>
    );
}

const ACTIVITY_ICON = {
    new: <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />,
    pending: <Clock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />,
    done: <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />,
};

function ActivityCard() {
    const { data: items, isPending, isError, error, refetch } = useAdminActivity();
    return (
        <Card className="gap-4">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Activity className="size-4 text-primary" aria-hidden />
                    Recent activity
                </CardTitle>
                <CardDescription>Latest changes across projects and leads</CardDescription>
            </CardHeader>
            <CardContent>
                {isPending ? (
                    <div className="space-y-3">
                        {Array.from({ length: 5 }, (_, i) => (
                            <Skeleton key={i} className="h-10" />
                        ))}
                    </div>
                ) : isError ? (
                    <ErrorState title="Could not load activity" error={error} onRetry={refetch} />
                ) : items.length === 0 ? (
                    <EmptyState icon={Activity} title="No activity yet" className="h-64" />
                ) : (
                    <ScrollArea className="h-64 pr-3">
                        <ol className="space-y-3">
                            {items.map((item, i) => (
                                <li key={item.id ?? i} className="flex gap-3">
                                    {ACTIVITY_ICON[item.kind]}
                                    <div className="min-w-0">
                                        <p className="text-sm text-foreground">{item.text}</p>
                                        <time dateTime={item.timestamp} className="text-xs text-muted-foreground">
                                            {new Date(item.timestamp).toLocaleString()}
                                        </time>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </ScrollArea>
                )}
            </CardContent>
        </Card>
    );
}

function DashboardSkeleton() {
    return (
        <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-28" />
                ))}
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
                <Skeleton className="h-80" />
                <Skeleton className="h-80" />
            </div>
        </div>
    );
}

export default function AdminDashboardPage() {
    const { data: stats, isPending, isError, error, refetch } = useAdminStats();

    return (
        <div className="space-y-4">
            <PageHeader title="Dashboard" description="Agency-wide overview and recent activity." />

            {isPending ? (
                <DashboardSkeleton />
            ) : isError ? (
                <ErrorState title="Could not load the dashboard" error={error} onRetry={refetch} />
            ) : (
                <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatCard label="Revenue this month" value={usd(stats.mrr)} hint="Paid invoices" icon={DollarSign} />
                        <StatCard
                            label="Active projects"
                            value={stats.active_projects ?? 0}
                            hint="Not yet complete"
                            icon={Briefcase}
                        />
                        <StatCard
                            label="Leads"
                            value={stats.total_leads ?? 0}
                            hint={stats.new_leads ? `${stats.new_leads} new` : 'None new'}
                            icon={Zap}
                        />
                        <StatCard label="Clients" value={stats.total_clients ?? 0} icon={Users} />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
                        <RevenueChart data={stats.revenue_overview} />
                        <ActivityCard />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-2">
                        <ProjectStatusChart data={stats.project_status} />
                        <ClientAcquisitionChart data={stats.client_acquisition} />
                    </div>

                    <ClientMap data={stats.map_data} />
                </>
            )}
        </div>
    );
}
