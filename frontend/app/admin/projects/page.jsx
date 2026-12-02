'use client';

import { Suspense, useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, Briefcase, CheckCircle2, Columns3, DollarSign, List, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import ProjectBoard from '@/components/admin/projects/ProjectBoard';
import ProjectQuickActions from '@/components/admin/projects/ProjectQuickActions';
import { DeadlineText, PriorityLabel, ProgressMeter, ProjectStatusBadge, StageBadge } from '@/components/admin/projects/ProjectBits';
import { useAdminClients } from '@/hooks/useAdminClients';
import { useAdminSellers } from '@/hooks/useAdminSellers';
import { useAdminProjects, useQuickProjectPatch } from '@/hooks/useAdminProjects';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { PRIORITIES, STAGE_LABEL, STAGES, STATUSES, deadlineLabel, isLocked, usd } from '@/lib/project-meta';

const ALL = '__all__';

/**
 * A URL search param as state. Uses history.replaceState, which Next keeps in sync with
 * useSearchParams without a server round trip. router.replace() re-requested the page through
 * the auth proxy on every click, which made the Board/List tabs and "Show closed" feel stuck.
 */
function setSearchParams(update) {
    const sp = new URLSearchParams(window.location.search);
    update(sp);
    const qs = sp.toString();
    // State must be null: if it carries Next's own `__NA` marker (copying window.history.state does),
    // Next treats the call as internal and never updates useSearchParams, so the controls stick.
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
}

function useFilterParam(name) {
    const params = useSearchParams();
    const value = params.get(name) ?? '';
    const set = (next) =>
        setSearchParams((sp) => {
            if (next) sp.set(name, next);
            else sp.delete(name);
        });
    return [value, set];
}

function SummaryCards({ projects, isPending }) {
    const open = projects.filter((p) => p.status === 'active' || p.status === 'on_hold');
    const pipeline = open.reduce((s, p) => s + Number(p.value || 0), 0);
    const overdue = open.filter((p) => deadlineLabel(p.deadline)?.tone === 'danger').length;
    const completed = projects.filter((p) => p.status === 'completed').length;
    const cards = [
        ['Open projects', open.length, 'Active or on hold', Briefcase],
        ['Pipeline value', usd(pipeline), 'Open projects only', DollarSign],
        ['Overdue', overdue, 'Past their deadline', AlertTriangle],
        ['Completed', completed, 'All time', CheckCircle2],
    ];
    return (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {cards.map(([label, value, hint, Icon]) => (
                <Card key={label} className="gap-1 py-4">
                    <CardHeader className="px-4">
                        <CardDescription className="flex items-center justify-between">
                            {label}
                            <Icon className="size-4 text-muted-foreground" aria-hidden />
                        </CardDescription>
                        <CardTitle className="text-xl tabular-nums">{isPending ? <Skeleton className="h-7 w-16" /> : value}</CardTitle>
                        <p className="text-xs text-muted-foreground">{hint}</p>
                    </CardHeader>
                </Card>
            ))}
        </div>
    );
}

function FilterSelect({ label, value, onChange, options }) {
    return (
        <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? '' : v)}>
            <SelectTrigger className="h-9 w-full sm:w-36" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={ALL}>All {label.toLowerCase()}</SelectItem>
                {options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                        {o.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

const makeColumns = (onPatch) => [
    {
        accessorKey: 'title',
        header: ({ column }) => <SortHeader column={column}>Project</SortHeader>,
        meta: { className: 'min-w-56 whitespace-normal' },
        cell: ({ row }) => (
            <div className="min-w-0">
                <Link
                    href={`/admin/projects/${row.original.id}`}
                    className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                >
                    {row.original.title}
                </Link>
                <div className="text-xs text-muted-foreground">
                    <span className="font-mono">{row.original.id}</span> · {row.original.client_name || 'No client'}
                </div>
            </div>
        ),
    },
    {
        accessorKey: 'stage',
        header: ({ column }) => <SortHeader column={column}>Stage</SortHeader>,
        sortingFn: (a, b) => STAGES.indexOf(a.original.stage) - STAGES.indexOf(b.original.stage),
        cell: ({ row }) => <StageBadge stage={row.original.stage} />,
    },
    {
        accessorKey: 'status',
        header: ({ column }) => <SortHeader column={column}>Status</SortHeader>,
        // Lifecycle order: active → on hold → completed → cancelled.
        sortingFn: (a, b) =>
            STATUSES.findIndex((s) => s.value === a.original.status) -
            STATUSES.findIndex((s) => s.value === b.original.status),
        cell: ({ row }) => <ProjectStatusBadge status={row.original.status} />,
    },
    {
        accessorKey: 'priority',
        header: ({ column }) => <SortHeader column={column}>Priority</SortHeader>,
        sortingFn: (a, b) => PRIORITIES.indexOf(a.original.priority) - PRIORITIES.indexOf(b.original.priority),
        meta: { className: 'hidden md:table-cell' },
        cell: ({ row }) => <PriorityLabel priority={row.original.priority} />,
    },
    {
        id: 'progress',
        header: 'Progress',
        meta: { className: 'hidden lg:table-cell w-44' },
        cell: ({ row }) => <ProgressMeter project={row.original} />,
    },
    {
        accessorKey: 'deadline',
        header: ({ column }) => <SortHeader column={column}>Deadline</SortHeader>,
        meta: { className: 'hidden sm:table-cell' },
        cell: ({ row }) => <DeadlineText deadline={row.original.deadline} className="text-sm" />,
    },
    {
        accessorKey: 'value',
        header: ({ column }) => <SortHeader column={column}>Value</SortHeader>,
        sortingFn: (a, b) => Number(a.original.value || 0) - Number(b.original.value || 0),
        cell: ({ row }) => <span className="tabular-nums">{usd(row.original.value)}</span>,
    },
    {
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => (
            <RowActions label={`Actions for ${row.original.id}`}>
                <ProjectQuickActions project={row.original} onPatch={onPatch} />
            </RowActions>
        ),
    },
];

function ProjectsView() {
    const [clientId, setClientId] = useFilterParam('client');
    const [sellerId, setSellerId] = useFilterParam('seller'); // the assigned seller's user id
    const [stage, setStage] = useFilterParam('stage');
    const [priority, setPriority] = useFilterParam('priority');
    const [view, setView] = useFilterParam('view');
    const [closed, setClosed] = useFilterParam('closed');
    const showClosed = closed === '1';
    const [search, setSearch] = useState('');
    const isSmall = useMediaQuery('(max-width: 639px)');
    const effectiveView = view || (isSmall ? 'list' : 'board');

    const serverFilters = useMemo(
        () => ({ ...(clientId && { client: clientId }), ...(sellerId && { assigned_to: sellerId }) }),
        [clientId, sellerId],
    );
    const { data, isPending, isError, error, refetch } = useAdminProjects(serverFilters);
    const clients = useAdminClients();
    const sellers = useAdminSellers();
    const { mutate: quickPatch } = useQuickProjectPatch();
    const onPatch = useCallback((id, patch) => quickPatch({ id, patch }), [quickPatch]);
    const columns = useMemo(() => makeColumns(onPatch), [onPatch]);
    const all = useMemo(() => data ?? [], [data]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return all.filter(
            (p) =>
                (!stage || p.stage === stage) &&
                (!priority || p.priority === priority) &&
                (!q || [p.title, p.id, p.client_name].some((s) => String(s ?? '').toLowerCase().includes(q))),
        );
    }, [all, stage, priority, search]);
    // Board and list show work in flight: completed and cancelled projects are hidden unless asked for.
    const visible = useMemo(
        () => (showClosed ? filtered : filtered.filter((p) => !isLocked(p))),
        [filtered, showClosed],
    );
    const closedCount = filtered.filter(isLocked).length;

    const clientName = clients.data?.find((c) => String(c.id) === clientId)?.full_name;
    const seller = sellers.data?.find((s) => String(s.user_id) === sellerId);
    const sellerName = seller?.display_name || seller?.full_name || seller?.username;
    const hasFilters = Boolean(stage || priority || clientId || sellerId || search);
    const scope = [
        clientId && `for ${clientName || clientId}`,
        sellerId && `assigned to ${sellerName || `seller ${sellerId}`}`,
    ].filter(Boolean);
    // View and "Show closed" are display settings, not filters, so they survive.
    const clearAll = () => {
        setSearch('');
        setSearchParams((sp) => {
            for (const key of [...sp.keys()]) if (key !== 'view' && key !== 'closed') sp.delete(key);
        });
    };

    return (
        <div className="space-y-4">
            <PageHeader
                title="Projects"
                description={scope.length ? `Projects ${scope.join(', ')}.` : 'Every client project, by stage.'}
                actions={
                    <Tabs value={effectiveView} onValueChange={setView}>
                        <TabsList aria-label="View">
                            <TabsTrigger value="board" className="gap-1.5">
                                <Columns3 className="size-4" aria-hidden />
                                Board
                            </TabsTrigger>
                            <TabsTrigger value="list" className="gap-1.5">
                                <List className="size-4" aria-hidden />
                                List
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                }
            />

            {isError ? (
                <ErrorState title="Could not load projects" error={error} onRetry={refetch} />
            ) : (
                <>
                    <SummaryCards projects={all} isPending={isPending} />

                    {/* Five filters plus search don't fit one row at laptop widths: let the row wrap. */}
                    <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
                        <div className="relative w-full lg:w-72 lg:shrink-0">
                            <Search
                                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                                aria-hidden
                            />
                            <Input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search by title, ID or client…"
                                aria-label="Search projects"
                                className="h-9 pl-8"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                            <FilterSelect
                                label="Stages"
                                value={stage}
                                onChange={setStage}
                                options={STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))}
                            />
                            <FilterSelect
                                label="Priorities"
                                value={priority}
                                onChange={setPriority}
                                options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                            />
                            <div className="col-span-2 sm:col-span-1">
                                <FilterSelect
                                    label="Clients"
                                    value={clientId}
                                    onChange={setClientId}
                                    options={(clients.data ?? []).map((c) => ({
                                        value: String(c.id),
                                        label: c.full_name || c.company_name || c.username || c.id,
                                    }))}
                                />
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                                <FilterSelect
                                    label="Sellers"
                                    value={sellerId}
                                    onChange={setSellerId}
                                    options={(sellers.data ?? [])
                                        .filter((s) => s.user_id != null)
                                        .map((s) => ({
                                            value: String(s.user_id),
                                            label: s.display_name || s.full_name || s.username || s.id,
                                        }))}
                                />
                            </div>
                        </div>
                        {hasFilters && (
                            <Button variant="ghost" className="h-9 self-start lg:self-auto" onClick={clearAll}>
                                <X />
                                Clear filters
                            </Button>
                        )}
                        <div className="flex items-center gap-4 self-start lg:ml-auto lg:self-auto">
                            <div className="flex items-center gap-2">
                                <Switch
                                    id="show-closed"
                                    className="cursor-pointer"
                                    checked={showClosed}
                                    onCheckedChange={(on) => setClosed(on ? '1' : '')}
                                />
                                <Label htmlFor="show-closed" className="cursor-pointer whitespace-nowrap text-sm font-normal text-muted-foreground">
                                    Show closed{closedCount > 0 && <span className="tabular-nums"> ({closedCount})</span>}
                                </Label>
                            </div>
                            <Badge variant="outline" className="tabular-nums" aria-live="polite">
                                {isPending
                                    ? 'Loading…'
                                    : `${visible.length} of ${all.length}`}
                            </Badge>
                        </div>
                    </div>

                    {isPending ? (
                        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-busy="true" aria-label="Loading projects">
                            {STAGES.map((s) => (
                                <Skeleton key={s} className="h-64" />
                            ))}
                        </div>
                    ) : all.length === 0 ? (
                        <Card>
                            <EmptyState
                                icon={Briefcase}
                                title={clientId ? 'This client has no projects yet' : 'No projects yet'}
                                description="Projects are created when you convert a lead or a client checks out a service."
                            >
                                <Button asChild variant="outline" size="sm" className="mt-2">
                                    <Link href="/admin/leads">Go to leads</Link>
                                </Button>
                            </EmptyState>
                        </Card>
                    ) : effectiveView === 'board' ? (
                        <ProjectBoard projects={visible} onPatch={onPatch} />
                    ) : (
                        <DataTable
                            columns={columns}
                            data={visible}
                            initialSorting={[{ id: 'deadline', desc: false }]}
                            noResults="No projects match these filters."
                            getRowId={(r) => String(r.id)}
                        />
                    )}
                </>
            )}
        </div>
    );
}

export default function AdminProjectsPage() {
    return (
        <Suspense fallback={<Skeleton className="h-96" />}>
            <ProjectsView />
        </Suspense>
    );
}
