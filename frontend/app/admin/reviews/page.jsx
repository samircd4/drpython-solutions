'use client';

import { useMemo, useState } from 'react';
import { ImageIcon, RotateCw, Star, Trash2 } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import { reviewAverage, useAdminReviews, useDeleteReview } from '@/hooks/useAdminReviews';

function Stars({ value, label }) {
    const v = Math.round(Number(value) || 0);
    return (
        <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${label ?? 'Rating'}: ${value ?? 0} out of 5`}>
            {[1, 2, 3, 4, 5].map((s) => (
                <Star
                    key={s}
                    aria-hidden
                    className={s <= v ? 'size-3.5 fill-primary text-primary' : 'size-3.5 text-muted-foreground/40'}
                />
            ))}
        </span>
    );
}

const avg = (rows, key) => {
    const vals = rows.map((r) => Number(r[key])).filter((n) => n > 0);
    return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—';
};

export default function AdminReviewsPage() {
    const { data, isPending, isError, error, refetch, isFetching } = useAdminReviews();
    const del = useDeleteReview();
    const [toDelete, setToDelete] = useState(null);
    const rows = useMemo(() => (data ?? []).map((r) => ({ ...r, average: reviewAverage(r) })), [data]);

    const columns = useMemo(
        () => [
            {
                accessorKey: 'client_name',
                header: ({ column }) => <SortHeader column={column}>Client</SortHeader>,
                cell: ({ row }) => {
                    const r = row.original;
                    const avatar = r.avatar || r.client_avatar;
                    return (
                        <div className="flex items-center gap-3">
                            <Avatar className="size-8">
                                {avatar && <AvatarImage src={getFullAvatarUrl(avatar)} alt="" />}
                                <AvatarFallback className="text-xs">
                                    {(r.client_name || 'C').slice(0, 1).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                                <div className="font-medium text-foreground">{r.client_name || '—'}</div>
                                <div className="max-w-56 truncate text-xs text-muted-foreground">
                                    {r.project_title}
                                    {r.service_title && ` · ${r.service_title}`}
                                </div>
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: 'average',
                header: ({ column }) => <SortHeader column={column}>Rating</SortHeader>,
                cell: ({ row }) => {
                    const r = row.original;
                    return (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span tabIndex={0} className="inline-flex items-center gap-1.5 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                                    <Stars value={r.average} label="Average rating" />
                                    <span className="tabular-nums text-foreground">{r.average ?? '—'}</span>
                                </span>
                            </TooltipTrigger>
                            <TooltipContent>
                                Communication {r.rating_communication} · Quality {r.rating_quality} · Timeliness{' '}
                                {r.rating_timeliness}
                            </TooltipContent>
                        </Tooltip>
                    );
                },
            },
            {
                accessorKey: 'comment',
                header: 'Comment',
                meta: { className: 'hidden md:table-cell max-w-md' },
                cell: ({ row }) => {
                    const r = row.original;
                    const img = r.review_image || r.completion_image_url;
                    return (
                        <div className="space-y-1">
                            <p className="line-clamp-2 whitespace-normal text-muted-foreground">
                                {r.comment || <span className="italic">No comment</span>}
                            </p>
                            {img && (
                                <a
                                    href={getFullAvatarUrl(img)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-primary underline-offset-4 hover:underline"
                                >
                                    <ImageIcon className="size-3.5" aria-hidden />
                                    Deliverable image
                                    {r.accept_portfolio_image ? ' (portfolio OK)' : ''}
                                </a>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: 'created_at',
                header: ({ column }) => <SortHeader column={column}>Date</SortHeader>,
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) =>
                    getValue() ? <span className="text-muted-foreground">{new Date(getValue()).toLocaleDateString()}</span> : '—',
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => (
                    <RowActions label={`Actions for review by ${row.original.client_name}`}>
                        <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(row.original)}>
                            <Trash2 />
                            Delete review
                        </DropdownMenuItem>
                    </RowActions>
                ),
            },
        ],
        [],
    );

    return (
        <div className="space-y-4">
            <PageHeader
                title="Reviews"
                description="Project and service reviews from clients."
                actions={
                    <Button variant="outline" size="sm" className="h-9" onClick={() => refetch()} disabled={isFetching}>
                        <RotateCw className={isFetching ? 'animate-spin' : undefined} />
                        Refresh
                    </Button>
                }
            />
            {isError ? (
                <ErrorState title="Could not load reviews" error={error} onRetry={refetch} />
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        {[
                            ['Reviews', rows.length],
                            ['Communication', avg(rows, 'rating_communication')],
                            ['Quality', avg(rows, 'rating_quality')],
                            ['Timeliness', avg(rows, 'rating_timeliness')],
                        ].map(([label, value]) => (
                            <Card key={label} className="gap-1 py-4">
                                <CardHeader className="px-4">
                                    <CardDescription>{label}</CardDescription>
                                    <CardTitle className="text-xl tabular-nums">
                                        {isPending ? <Skeleton className="h-7 w-12" /> : value}
                                    </CardTitle>
                                </CardHeader>
                            </Card>
                        ))}
                    </div>
                    <DataTable
                        columns={columns}
                        data={rows}
                        isLoading={isPending}
                        searchKeys={['client_name', 'project_title', 'service_title', 'comment']}
                        searchPlaceholder="Search reviews…"
                        initialSorting={[{ id: 'created_at', desc: true }]}
                        empty={<EmptyState icon={Star} title="No reviews yet" description="Clients can review a project once it's complete." />}
                        getRowId={(row) => String(row.id)}
                    />
                </>
            )}
            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(open) => !open && setToDelete(null)}
                title="Delete this review?"
                description={
                    toDelete
                        ? `The review by ${toDelete.client_name || 'this client'} on "${toDelete.project_title}" is removed for good. This can't be undone.`
                        : undefined
                }
                confirmLabel="Delete review"
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}
