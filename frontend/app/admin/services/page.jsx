'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, ImageIcon, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import { useAdminServices, useDeleteService, useToggleServicePublished } from '@/hooks/useAdminServices';

const TIER_ORDER = ['basic', 'standard', 'premium'];

function PublishSwitch({ service }) {
    const toggle = useToggleServicePublished();
    const id = `publish-${service.id}`;
    return (
        <div className="flex items-center gap-2">
            <Switch
                id={id}
                checked={Boolean(service.is_published)}
                onCheckedChange={(is_published) => toggle.mutate({ id: service.id, is_published })}
                aria-label={`Published: ${service.title}`}
            />
            <label htmlFor={id} className="text-xs text-muted-foreground">
                {service.is_published ? 'Published' : 'Draft'}
            </label>
        </div>
    );
}

export default function AdminServicesPage() {
    const { data, isPending, isError, error, refetch } = useAdminServices();
    const del = useDeleteService();
    const [toDelete, setToDelete] = useState(null);
    const rows = useMemo(
        () =>
            (data ?? []).map((s) => ({
                ...s,
                categoryLabel: s.category_name || s.category || '',
                statusLabel: s.is_published ? 'Published' : 'Draft',
            })),
        [data],
    );
    const categories = useMemo(
        () => [...new Set(rows.map((r) => r.categoryLabel).filter(Boolean))].sort(),
        [rows],
    );

    const columns = useMemo(
        () => [
            {
                accessorKey: 'title',
                header: ({ column }) => <SortHeader column={column}>Service</SortHeader>,
                cell: ({ row }) => {
                    const s = row.original;
                    const cover = s.cover_image_url || s.gallery?.[0];
                    return (
                        <div className="flex items-center gap-3">
                            <div className="flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted">
                                {cover ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- remote cover image
                                    <img src={cover} alt="" className="size-full object-cover" />
                                ) : (
                                    <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
                                )}
                            </div>
                            <div className="min-w-0">
                                <Link
                                    href={`/admin/services/${s.id}/edit`}
                                    className="font-medium text-foreground underline-offset-4 hover:underline"
                                >
                                    {s.title}
                                </Link>
                                <div className="max-w-72 truncate text-xs text-muted-foreground">{s.description}</div>
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: 'categoryLabel',
                header: 'Category',
                filterFn: 'equalsString',
                meta: { className: 'hidden md:table-cell' },
                cell: ({ getValue }) => (getValue() ? <Badge variant="outline">{getValue()}</Badge> : '—'),
            },
            {
                id: 'pricing',
                header: 'Pricing',
                meta: { className: 'hidden lg:table-cell' },
                cell: ({ row }) => {
                    const tiers = row.original.tiers;
                    if (!tiers) return '—';
                    return (
                        <dl className="grid grid-cols-[auto_auto] gap-x-3 text-xs">
                            {TIER_ORDER.filter((k) => tiers[k]).map((k) => (
                                <div key={k} className="contents">
                                    <dt className="text-muted-foreground capitalize">{k}</dt>
                                    <dd className="tabular-nums text-foreground">${Number(tiers[k].price || 0).toLocaleString()}</dd>
                                </div>
                            ))}
                        </dl>
                    );
                },
            },
            {
                accessorKey: 'statusLabel',
                header: 'Status',
                filterFn: 'equalsString',
                cell: ({ row }) => <PublishSwitch service={row.original} />,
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
                                <Link href={`/admin/services/${s.id}/edit`}>
                                    <Pencil />
                                    Edit
                                </Link>
                            </DropdownMenuItem>
                            {s.is_published && (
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
                title="Services"
                description="Marketplace services, their pricing tiers and whether they're live."
                actions={
                    <Button asChild className="h-9">
                        <Link href="/admin/services/new">
                            <Plus />
                            New service
                        </Link>
                    </Button>
                }
            />
            {isError ? (
                <ErrorState title="Could not load services" error={error} onRetry={refetch} />
            ) : (
                <DataTable
                    columns={columns}
                    data={rows}
                    isLoading={isPending}
                    searchKeys={['title', 'description', 'categoryLabel']}
                    searchPlaceholder="Search services…"
                    filter={
                        categories.length > 1
                            ? {
                                  columnId: 'categoryLabel',
                                  label: 'Categories',
                                  options: categories.map((c) => ({ value: c, label: c })),
                              }
                            : {
                                  columnId: 'statusLabel',
                                  label: 'Statuses',
                                  options: [
                                      { value: 'Published', label: 'Published' },
                                      { value: 'Draft', label: 'Draft' },
                                  ],
                              }
                    }
                    initialSorting={[{ id: 'title', desc: false }]}
                    empty={
                        <EmptyState icon={Layers} title="No services yet" description="Create the first one to list it on the marketplace.">
                            <Button asChild size="sm" className="mt-2">
                                <Link href="/admin/services/new">
                                    <Plus />
                                    New service
                                </Link>
                            </Button>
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
