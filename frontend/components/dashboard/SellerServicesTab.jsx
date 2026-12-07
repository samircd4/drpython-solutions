'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, ImageIcon, Pencil, Plus, Star, Store, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import StatusBadge from '@/components/admin/StatusBadge';
import { useDeleteSellerService, useSellerServices } from '@/hooks/useSellerDashboard';
import { SERVICE_STATUS_OPTIONS, serviceStatusLabel } from '@/lib/service-approval';

// serviceStatusLabel() → StatusBadge tone (06-design §1).
const STATUS_TONE = {
    Published: 'success',
    Draft: 'neutral',
    'Pending review': 'pending',
    'Changes requested': 'danger',
};

function ServiceStatus({ label }) {
    return (
        <StatusBadge status={label} tone={STATUS_TONE[label]} className="normal-case">
            {label}
        </StatusBadge>
    );
}

const editHref = (s) => `/dashboard/services/${s.id}/edit`;

function NewServiceButton({ size = 'default' }) {
    return (
        <Button asChild size={size} className={size === 'default' ? 'h-9' : undefined}>
            <Link href="/dashboard/services/new">
                <Plus />
                New service
            </Link>
        </Button>
    );
}

/** Seller dashboard → Services: the seller's marketplace listings and their review status. */
export default function SellerServicesTab() {
    const { data, isPending, isError, error, refetch } = useSellerServices();
    const del = useDeleteSellerService();
    const [toDelete, setToDelete] = useState(null);

    const rows = useMemo(
        () =>
            (data ?? []).map((s) => ({
                ...s,
                categoryLabel: s.category_name || s.category || '',
                statusLabel: serviceStatusLabel(s),
                fromPrice: Number(s.price) || 0,
            })),
        [data],
    );
    const pendingCount = rows.filter((r) => r.approval_status === 'pending').length;

    const columns = useMemo(
        () => [
            {
                accessorKey: 'title',
                header: ({ column }) => <SortHeader column={column}>Service</SortHeader>,
                meta: { className: 'whitespace-normal' },
                cell: ({ row }) => {
                    const s = row.original;
                    const cover = s.cover_image_url || s.gallery?.[0];
                    return (
                        <div className="flex items-start gap-3">
                            <div className="hidden h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted sm:flex">
                                {cover ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- remote cover image
                                    <img src={cover} alt="" className="size-full object-cover" />
                                ) : (
                                    <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
                                )}
                            </div>
                            <div className="min-w-0">
                                <Link
                                    href={editHref(s)}
                                    className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                                >
                                    {s.title}
                                </Link>
                                <div className="line-clamp-1 max-w-80 text-xs text-muted-foreground">{s.description}</div>
                                <div className="mt-1 sm:hidden">
                                    <ServiceStatus label={s.statusLabel} />
                                </div>
                                {s.approval_status === 'rejected' && s.review_note && (
                                    <p className="mt-1 max-w-80 text-xs text-red-400">
                                        <span className="font-medium">Changes requested:</span> {s.review_note}
                                    </p>
                                )}
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: 'categoryLabel',
                header: 'Category',
                meta: { className: 'hidden md:table-cell' },
                cell: ({ getValue }) => (getValue() ? <Badge variant="outline">{getValue()}</Badge> : '—'),
            },
            {
                accessorKey: 'fromPrice',
                header: ({ column }) => <SortHeader column={column}>From</SortHeader>,
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) =>
                    getValue() > 0 ? <span className="tabular-nums">${getValue().toLocaleString()}</span> : '—',
            },
            {
                accessorKey: 'rating',
                header: 'Rating',
                meta: { className: 'hidden lg:table-cell' },
                cell: ({ row }) => {
                    const s = row.original;
                    if (!s.reviews_count) return <span className="text-muted-foreground">No reviews</span>;
                    return (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                            <Star className="size-3.5 fill-yellow-400 text-yellow-400" aria-hidden />
                            {Number(s.rating).toFixed(1)}
                            <span className="text-muted-foreground">({s.reviews_count})</span>
                        </span>
                    );
                },
            },
            {
                accessorKey: 'statusLabel',
                header: 'Status',
                filterFn: 'equalsString',
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) => <ServiceStatus label={getValue()} />,
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => {
                    const s = row.original;
                    return (
                        <RowActions label={`Actions for ${s.title}`}>
                            <DropdownMenuItem asChild>
                                <Link href={editHref(s)}>
                                    <Pencil />
                                    Edit
                                </Link>
                            </DropdownMenuItem>
                            {s.is_published && s.approval_status === 'approved' && (
                                <DropdownMenuItem asChild>
                                    <a href={`/services/${s.slug || s.id}`} target="_blank" rel="noreferrer">
                                        <ExternalLink />
                                        View on site
                                    </a>
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(s)}>
                                <Trash2 />
                                Delete
                            </DropdownMenuItem>
                        </RowActions>
                    );
                },
            },
        ],
        [],
    );

    return (
        <div className="space-y-4">
            <PageHeader
                title="My services"
                description={
                    pendingCount > 0
                        ? `${pendingCount} ${pendingCount === 1 ? 'listing is' : 'listings are'} waiting for an admin to review ${pendingCount === 1 ? 'it' : 'them'} before ${pendingCount === 1 ? 'it goes' : 'they go'} live.`
                        : 'Your marketplace listings. New listings and edits are reviewed by an admin before they go live.'
                }
                actions={<NewServiceButton />}
            />
            {isError ? (
                <ErrorState title="Could not load your services" error={error} onRetry={refetch} />
            ) : (
                <DataTable
                    columns={columns}
                    data={rows}
                    isLoading={isPending}
                    searchKeys={['title', 'description', 'categoryLabel']}
                    searchPlaceholder="Search services…"
                    filter={{
                        columnId: 'statusLabel',
                        label: 'Statuses',
                        options: SERVICE_STATUS_OPTIONS.map((v) => ({ value: v, label: v })),
                    }}
                    initialSorting={[{ id: 'title', desc: false }]}
                    empty={
                        <EmptyState
                            icon={Store}
                            title="No services yet"
                            description="Create your first listing. An admin reviews it, then it goes live on the marketplace."
                        >
                            <div className="mt-2">
                                <NewServiceButton size="sm" />
                            </div>
                        </EmptyState>
                    }
                    getRowId={(row) => String(row.id)}
                />
            )}
            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(open) => !open && setToDelete(null)}
                title="Delete this service?"
                description={toDelete ? `"${toDelete.title}" is removed from the marketplace for good. This can't be undone.` : undefined}
                confirmLabel="Delete service"
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}
