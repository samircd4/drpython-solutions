'use client';

import { useCallback, useMemo, useState } from 'react';
import { Eye, EyeOff, ExternalLink, Pencil, Store } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import StatusBadge from '@/components/admin/StatusBadge';
import SellerEditSheet from '@/components/admin/sellers/SellerEditSheet';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import { useAdminSellers, useUpdateAdminSeller } from '@/hooks/useAdminSellers';

const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

/**
 * Public-profile state as staff see it. "Public" mirrors SellerProfile.objects.public() except
 * for user.is_active, which this list doesn't carry.
 */
function profileState(s) {
    if (s.hidden_by_staff) return 'Hidden by staff';
    if (!s.is_public) return 'Private';
    if (s.status !== 'active' || !s.slug) return 'Not live';
    return 'Public';
}
const PROFILE_TONE = { Public: 'success', Private: 'neutral', 'Not live': 'pending', 'Hidden by staff': 'danger' };

function toRow(s) {
    return { ...s, name: s.name || s.username || '—', profile: profileState(s), rating: Number(s.rating) || 0 };
}

export default function SellersPage() {
    const { data, isPending, isError, error, refetch } = useAdminSellers();
    const { mutate: updateSeller, isPending: updating } = useUpdateAdminSeller();
    const [editId, setEditId] = useState(null);
    const [toHide, setToHide] = useState(null);
    const rows = useMemo(() => (data ?? []).map(toRow), [data]);
    const editing = rows.find((s) => s.id === editId) ?? null;

    const setHidden = useCallback(
        (seller, hidden) =>
            updateSeller(
            { id: seller.id, changes: { hidden_by_staff: hidden } },
            {
                onSuccess: () => {
                    toast.success(hidden ? `${seller.name}'s profile is hidden` : `${seller.name}'s profile is restored`);
                    setToHide(null);
                },
                onError: (err) => toast.error(err?.message || 'Could not update this seller'),
            },
        ),
        [updateSeller],
    );

    const columns = useMemo(
        () => [
            {
                accessorKey: 'name',
                header: ({ column }) => <SortHeader column={column}>Seller</SortHeader>,
                cell: ({ row }) => (
                    <div className="flex items-center gap-3">
                        <Avatar className="size-8">
                            {row.original.avatar && <AvatarImage src={row.original.avatar} alt="" />}
                            <AvatarFallback className="text-xs">{initials(row.original.name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 max-w-40 sm:max-w-xs lg:max-w-md">
                            <div className="truncate font-medium text-foreground">{row.original.name}</div>
                            <div className="truncate text-xs text-muted-foreground">
                                <span className="font-mono">{row.original.id}</span>
                                {row.original.title_headline && ` · ${row.original.title_headline}`}
                            </div>
                        </div>
                    </div>
                ),
            },
            {
                accessorKey: 'profile',
                header: 'Public profile',
                filterFn: 'equalsString',
                cell: ({ getValue }) => <StatusBadge status={getValue()} tone={PROFILE_TONE[getValue()]} />,
            },
            {
                accessorKey: 'status',
                header: 'Account',
                cell: ({ getValue }) => <StatusBadge status={getValue()} />,
                meta: { className: 'hidden md:table-cell' },
            },
            {
                accessorKey: 'seller_level',
                header: 'Level',
                cell: ({ getValue }) => <span className="text-muted-foreground">{getValue() || '—'}</span>,
                meta: { className: 'hidden lg:table-cell' },
            },
            {
                accessorKey: 'rating',
                header: ({ column }) => <SortHeader column={column}>Rating</SortHeader>,
                cell: ({ row }) =>
                    row.original.reviews_count > 0 ? (
                        <span className="tabular-nums">
                            {row.original.rating.toFixed(1)}{' '}
                            <span className="text-muted-foreground">({row.original.reviews_count})</span>
                        </span>
                    ) : (
                        <span className="text-muted-foreground">New</span>
                    ),
                meta: { className: 'hidden sm:table-cell' },
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => {
                    const s = row.original;
                    return (
                        <RowActions label={`Actions for ${s.name}`}>
                            <DropdownMenuItem className="cursor-pointer" onSelect={() => setEditId(s.id)}>
                                <Pencil />
                                Edit profile
                            </DropdownMenuItem>
                            {s.profile === 'Public' && (
                                <DropdownMenuItem asChild className="cursor-pointer">
                                    <a href={`/sellers/${s.slug}`} target="_blank" rel="noopener">
                                        <ExternalLink />
                                        View public page
                                    </a>
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            {s.hidden_by_staff ? (
                                <DropdownMenuItem className="cursor-pointer" onSelect={() => setHidden(s, false)}>
                                    <Eye />
                                    Restore profile
                                </DropdownMenuItem>
                            ) : (
                                <DropdownMenuItem variant="destructive" className="cursor-pointer" onSelect={() => setToHide(s)}>
                                    <EyeOff />
                                    Hide profile
                                </DropdownMenuItem>
                            )}
                        </RowActions>
                    );
                },
            },
        ],
        [setHidden],
    );

    return (
        <div className="space-y-4">
            <PageHeader
                title="Sellers"
                description="Seller accounts and their public profiles. Hide a profile to take it off /sellers at once."
            />
            {isError ? (
                <ErrorState title="Could not load sellers" error={error} onRetry={refetch} />
            ) : (
                <DataTable
                    columns={columns}
                    data={rows}
                    isLoading={isPending}
                    searchKeys={['name', 'username', 'email', 'id', 'slug', 'title_headline']}
                    searchPlaceholder="Search sellers…"
                    filter={{
                        columnId: 'profile',
                        label: 'Profiles',
                        options: Object.keys(PROFILE_TONE).map((v) => ({ value: v, label: v })),
                    }}
                    initialSorting={[{ id: 'name', desc: false }]}
                    empty={
                        <EmptyState
                            icon={Store}
                            title="No sellers yet"
                            description="A seller profile is created when someone chooses “Become a seller”."
                        />
                    }
                    getRowId={(row) => String(row.id)}
                />
            )}
            <SellerEditSheet seller={editing} onOpenChange={(open) => !open && setEditId(null)} />
            <ConfirmDialog
                open={Boolean(toHide)}
                onOpenChange={(open) => !open && setToHide(null)}
                title={toHide ? `Hide ${toHide.name}'s profile?` : 'Hide profile?'}
                description="It disappears from the seller directory, search and the sitemap, and links to it stop working. The seller can't turn it back on; you can restore it here."
                confirmLabel="Hide profile"
                pending={updating}
                onConfirm={() => setHidden(toHide, true)}
            />
        </div>
    );
}
