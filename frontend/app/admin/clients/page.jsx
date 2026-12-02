'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Briefcase, ChevronRight, Eye, Users } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import StatusBadge from '@/components/admin/StatusBadge';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import { useAdminClientProjects, useAdminClients } from '@/hooks/useAdminClients';

const usd = (n) => `$${Number(n || 0).toLocaleString()}`;
const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

/** Table row shape. "Active" means the client has paid something (lifetime_value > 0). */
function toRow(c) {
    return {
        ...c,
        name: c.full_name || c.username || '—',
        company: c.company_name || '',
        ltv: Number(c.lifetime_value) || 0,
        status: Number(c.lifetime_value) > 0 ? 'Active' : 'Inactive',
    };
}

function ClientProjects({ clientId }) {
    const { data: projects, isPending, isError, error, refetch } = useAdminClientProjects(clientId);
    if (isPending) return <Skeleton className="h-20" />;
    if (isError) return <ErrorState title="Could not load projects" error={error} onRetry={refetch} />;
    if (!projects.length) return <p className="text-sm text-muted-foreground">No projects yet.</p>;
    return (
        <ul className="divide-y divide-border rounded-md border border-border">
            {projects.map((p) => (
                <li key={p.id}>
                    <Link
                        href={`/admin/projects/${p.id}`}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
                    >
                        <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-foreground">{p.title}</div>
                            <div className="text-xs text-muted-foreground">
                                <span className="font-mono">{p.id}</span> · {usd(p.value)}
                            </div>
                        </div>
                        <StatusBadge status={p.stage} tone="info" />
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                    </Link>
                </li>
            ))}
        </ul>
    );
}

function ClientSheet({ client, onOpenChange }) {
    return (
        <Sheet open={Boolean(client)} onOpenChange={onOpenChange}>
            <SheetContent className="w-full gap-0 sm:max-w-lg">
                {client && (
                    <>
                        <SheetHeader className="border-b border-border">
                            <SheetTitle>{client.name}</SheetTitle>
                            <SheetDescription>{client.company || 'No company'}</SheetDescription>
                        </SheetHeader>
                        <div className="flex-1 space-y-5 overflow-y-auto p-4">
                            <dl className="grid grid-cols-2 gap-3 text-sm">
                                {[
                                    ['Client ID', <span key="id" className="font-mono">{client.id}</span>],
                                    ['Email', client.email || '—'],
                                    ['Country', client.country || '—'],
                                    ['Joined', client.joined_at ? new Date(client.joined_at).toLocaleDateString() : '—'],
                                    ['Lifetime value', usd(client.ltv)],
                                    ['Status', <StatusBadge key="s" status={client.status} />],
                                ].map(([label, value]) => (
                                    <div key={label} className="min-w-0 rounded-md border border-border p-2.5">
                                        <dt className="text-xs text-muted-foreground">{label}</dt>
                                        <dd className="mt-0.5 break-words text-foreground">{value}</dd>
                                    </div>
                                ))}
                            </dl>
                            <section className="space-y-2">
                                <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                                    <Briefcase className="size-4 text-muted-foreground" aria-hidden />
                                    Projects
                                </h3>
                                <ClientProjects clientId={client.id} />
                            </section>
                        </div>
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}

export default function ClientsPage() {
    const { data, isPending, isError, error, refetch } = useAdminClients();
    const [selectedId, setSelectedId] = useState(null);
    const rows = useMemo(() => (data ?? []).map(toRow), [data]);
    const selected = rows.find((c) => c.id === selectedId) ?? null;

    const totals = useMemo(() => {
        const revenue = rows.reduce((s, c) => s + c.ltv, 0);
        return {
            count: rows.length,
            active: rows.filter((c) => c.status === 'Active').length,
            revenue,
            avg: rows.length ? revenue / rows.length : 0,
        };
    }, [rows]);

    const columns = useMemo(
        () => [
            {
                accessorKey: 'name',
                header: ({ column }) => <SortHeader column={column}>Client</SortHeader>,
                cell: ({ row }) => (
                    <div className="flex items-center gap-3">
                        <Avatar className="size-8">
                            <AvatarFallback className="text-xs">{initials(row.original.name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                            <div className="font-medium text-foreground">{row.original.name}</div>
                            <div className="text-xs text-muted-foreground">
                                <span className="font-mono">{row.original.id}</span>
                                {row.original.company && ` · ${row.original.company}`}
                            </div>
                        </div>
                    </div>
                ),
            },
            {
                accessorKey: 'status',
                header: 'Status',
                filterFn: 'equalsString',
                cell: ({ getValue }) => <StatusBadge status={getValue()} />,
            },
            {
                accessorKey: 'ltv',
                header: ({ column }) => <SortHeader column={column}>Lifetime value</SortHeader>,
                cell: ({ getValue }) => <span className="tabular-nums">{usd(getValue())}</span>,
            },
            {
                accessorKey: 'country',
                header: 'Country',
                cell: ({ getValue }) => getValue() || '—',
                meta: { className: 'hidden md:table-cell' },
            },
            {
                accessorKey: 'joined_at',
                header: ({ column }) => <SortHeader column={column}>Joined</SortHeader>,
                cell: ({ getValue }) =>
                    getValue() ? (
                        <span className="text-muted-foreground">
                            {new Date(getValue()).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                        </span>
                    ) : (
                        '—'
                    ),
                meta: { className: 'hidden sm:table-cell' },
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => (
                    <RowActions label={`Actions for ${row.original.name}`}>
                        <DropdownMenuItem onSelect={() => setSelectedId(row.original.id)}>
                            <Eye />
                            View details
                        </DropdownMenuItem>
                    </RowActions>
                ),
            },
        ],
        [],
    );

    return (
        <div className="space-y-4">
            <PageHeader title="Clients" description="Everyone with a client profile, their projects and lifetime value." />
            {isError ? (
                <ErrorState title="Could not load clients" error={error} onRetry={refetch} />
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        {[
                            ['Clients', totals.count],
                            ['Active (have paid)', totals.active],
                            ['Lifetime revenue', usd(totals.revenue)],
                            ['Average value', usd(Math.round(totals.avg))],
                        ].map(([label, value]) => (
                            <Card key={label} className="gap-1 py-4">
                                <CardHeader className="px-4">
                                    <CardDescription>{label}</CardDescription>
                                    <CardTitle className="text-xl tabular-nums">
                                        {isPending ? <Skeleton className="h-7 w-16" /> : value}
                                    </CardTitle>
                                </CardHeader>
                            </Card>
                        ))}
                    </div>
                    <DataTable
                        columns={columns}
                        data={rows}
                        isLoading={isPending}
                        searchKeys={['name', 'company', 'email', 'id']}
                        searchPlaceholder="Search clients…"
                        filter={{
                            columnId: 'status',
                            label: 'Statuses',
                            options: [
                                { value: 'Active', label: 'Active' },
                                { value: 'Inactive', label: 'Inactive' },
                            ],
                        }}
                        initialSorting={[{ id: 'joined_at', desc: true }]}
                        empty={
                            <EmptyState
                                icon={Users}
                                title="No clients yet"
                                description="A client profile is created when a lead is converted or a buyer checks out."
                            />
                        }
                        getRowId={(row) => String(row.id)}
                    />
                </>
            )}
            <ClientSheet client={selected} onOpenChange={(open) => !open && setSelectedId(null)} />
        </div>
    );
}
