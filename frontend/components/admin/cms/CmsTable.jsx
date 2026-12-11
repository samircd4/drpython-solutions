'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Briefcase, ExternalLink, ImageIcon, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import { SellerFilter } from '@/components/admin/filters/PeopleFilters';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { cmsConfig, useCmsList, useToggleCmsPublished } from '@/hooks/useAdminCms';
import { PORTFOLIO_CATEGORIES } from '@/lib/schemas/cms';

const CATEGORY_LABEL = Object.fromEntries(PORTFOLIO_CATEGORIES.map((c) => [c.value, c.label]));
const tagName = (t) => (typeof t === 'string' ? t : t?.name || '');
const formatDate = (iso) =>
    iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** Cover thumbnail; falls back to an icon when there's no image or it fails to load. */
function Thumb({ src }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) return <ImageIcon className="size-4 text-muted-foreground" aria-hidden />;
    // eslint-disable-next-line @next/next/no-img-element -- remote cover image
    return <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />;
}

function PublishSwitch({ kind, scope, entry }) {
    const toggle = useToggleCmsPublished(kind, scope);
    const field = cmsConfig(kind, scope).publishedField;
    const id = `publish-${kind}-${entry.id}`;
    return (
        <div className="flex items-center gap-2">
            <Switch
                id={id}
                checked={Boolean(entry[field])}
                onCheckedChange={(value) => toggle.mutate({ id: entry.id, value })}
                aria-label={`Published: ${entry.title}`}
            />
            <label htmlFor={id} className="hidden text-xs text-muted-foreground sm:inline">
                {entry[field] ? 'Published' : 'Draft'}
            </label>
        </div>
    );
}

/**
 * One CMS list (portfolio or journal) as a DataTable with search, status filter and row menu.
 * Editing happens on its own page; `onDelete({ kind, entry })` asks the parent to confirm and
 * `onComments(entry)` opens comment moderation (journal only). `scope="seller"` lists the
 * seller's own entries and shows their technologies (see SELLER_CMS).
 */
export default function CmsTable({ kind, scope = 'admin', onDelete, onComments }) {
    const cfg = cmsConfig(kind, scope);
    const { data, isPending, isError, error, refetch } = useCmsList(kind, scope);
    const rows = useMemo(
        () =>
            (data ?? []).map((e) => ({
                ...e,
                tagNames: (e[cfg.tagsField] ?? []).map(tagName).filter(Boolean),
                tagsText: (e[cfg.tagsField] ?? []).map(tagName).join(' '),
                statusLabel: e[cfg.publishedField] ? 'Published' : 'Draft',
                date: kind === 'blog' ? e.published_at || e.created_at : e.created_at,
                authorKey: e.author_username || '',
                authorName: e.author_full_name || e.author_username || 'DrPython Team',
            })),
        [data, kind, cfg.publishedField, cfg.tagsField],
    );

    const columns = useMemo(
        () => [
            {
                accessorKey: 'title',
                header: ({ column }) => <SortHeader column={column}>Title</SortHeader>,
                cell: ({ row }) => {
                    const e = row.original;
                    return (
                        <div className="flex items-center gap-3">
                            {kind === 'portfolio' && (
                                <div className="hidden h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted sm:flex">
                                    <Thumb src={e.cover_image_url || e.image} />
                                </div>
                            )}
                            <div className="min-w-0 max-w-44 whitespace-normal sm:max-w-sm">
                                <Link
                                    href={cfg.editHref(e.id)}
                                    className="font-medium text-foreground underline-offset-4 hover:underline"
                                >
                                    {e.title}
                                </Link>
                                <div className="truncate font-mono text-xs text-muted-foreground">
                                    {e.id} · /{e.slug}
                                </div>
                            </div>
                        </div>
                    );
                },
            },
            // Admin only: who wrote it (a seller, or the team). Sellers only ever see their own entries.
            ...(scope === 'admin'
                ? [
                      {
                          accessorKey: 'authorKey',
                          header: ({ column }) => <SortHeader column={column}>Seller</SortHeader>,
                          filterFn: 'equalsString',
                          sortingFn: (a, b) => a.original.authorName.localeCompare(b.original.authorName),
                          meta: { className: 'hidden md:table-cell' },
                          cell: ({ row }) => <span className="whitespace-nowrap text-foreground">{row.original.authorName}</span>,
                      },
                  ]
                : []),
            ...(kind === 'portfolio'
                ? [
                      {
                          accessorKey: 'category',
                          header: 'Category',
                          meta: { className: 'hidden lg:table-cell' },
                          cell: ({ getValue }) =>
                              getValue() ? <Badge variant="outline">{CATEGORY_LABEL[getValue()] ?? getValue()}</Badge> : '—',
                      },
                  ]
                : []),
            {
                id: 'tags',
                header: cfg.tagsField === 'tags' ? 'Tags' : 'Technologies',
                meta: { className: 'hidden md:table-cell' },
                cell: ({ row }) => {
                    const names = row.original.tagNames;
                    if (!names.length) return <span className="text-muted-foreground">—</span>;
                    return (
                        <div className="flex max-w-64 flex-wrap gap-1">
                            {names.slice(0, 4).map((n) => (
                                <Badge key={n} variant="secondary" className="font-normal">
                                    {n}
                                </Badge>
                            ))}
                            {names.length > 4 && <span className="text-xs text-muted-foreground">+{names.length - 4}</span>}
                        </div>
                    );
                },
            },
            ...(kind === 'blog'
                ? [
                      {
                          accessorKey: 'views_count',
                          header: ({ column }) => <SortHeader column={column}>Views</SortHeader>,
                          meta: { className: 'hidden xl:table-cell' },
                          cell: ({ getValue }) => <span className="tabular-nums">{Number(getValue() || 0).toLocaleString()}</span>,
                      },
                      {
                          accessorKey: 'likes_count',
                          header: ({ column }) => <SortHeader column={column}>Likes</SortHeader>,
                          meta: { className: 'hidden xl:table-cell' },
                          cell: ({ getValue }) => <span className="tabular-nums">{Number(getValue() || 0).toLocaleString()}</span>,
                      },
                      {
                          accessorKey: 'comments_total',
                          header: ({ column }) => <SortHeader column={column}>Comments</SortHeader>,
                          meta: { className: 'hidden lg:table-cell' },
                          cell: ({ row }) => {
                              const total = Number(row.original.comments_total ?? row.original.comments_count ?? 0);
                              const hidden = Number(row.original.comments_hidden || 0);
                              if (!total) return <span className="text-muted-foreground">0</span>;
                              // The seller list has no moderation: just the count.
                              if (!onComments) return <span className="tabular-nums">{total}</span>;
                              return (
                                  <button
                                      type="button"
                                      onClick={() => onComments?.(row.original)}
                                      className="whitespace-nowrap tabular-nums underline-offset-4 hover:underline"
                                      aria-label={`${total} comments${hidden ? `, ${hidden} hidden` : ''} on ${row.original.title}. Moderate`}
                                  >
                                      {total}
                                      {hidden > 0 && <span className="text-muted-foreground"> · {hidden} hidden</span>}
                                  </button>
                              );
                          },
                      },
                  ]
                : []),
            {
                accessorKey: 'date',
                header: ({ column }) => <SortHeader column={column}>{kind === 'blog' ? 'Published' : 'Created'}</SortHeader>,
                meta: { className: 'hidden sm:table-cell' },
                sortUndefined: 'last', // ISO strings sort correctly as text
                cell: ({ row }) => (
                    <span className="whitespace-nowrap tabular-nums text-muted-foreground">
                        {kind === 'blog' && !row.original.published_at ? '—' : formatDate(row.original.date)}
                    </span>
                ),
            },
            {
                accessorKey: 'statusLabel',
                header: 'Status',
                filterFn: 'equalsString',
                cell: ({ row }) => <PublishSwitch kind={kind} scope={scope} entry={row.original} />,
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => {
                    const e = row.original;
                    return (
                        <RowActions label={`Actions for ${e.title}`}>
                            <DropdownMenuItem asChild>
                                <Link href={cfg.editHref(e.id)}>
                                    <Pencil />
                                    Edit
                                </Link>
                            </DropdownMenuItem>
                            {e[cfg.publishedField] && (
                                <DropdownMenuItem asChild>
                                    <a href={cfg.publicPath(e)} target="_blank" rel="noreferrer">
                                        <ExternalLink />
                                        View on site
                                    </a>
                                </DropdownMenuItem>
                            )}
                            {kind === 'blog' && onComments && (
                                <DropdownMenuItem onSelect={() => onComments(e)}>
                                    <MessageSquare />
                                    Comments
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => onDelete({ kind, entry: e })}>
                                <Trash2 />
                                Delete
                            </DropdownMenuItem>
                        </RowActions>
                    );
                },
            },
        ],
        [kind, scope, cfg, onDelete, onComments],
    );

    if (isError) {
        return (
            <ErrorState
                title={kind === 'portfolio' ? 'Could not load case studies' : `Could not load ${cfg.noun.toLowerCase()}s`}
                error={error}
                onRetry={refetch}
            />
        );
    }

    const noun = cfg.noun.toLowerCase();
    return (
        <DataTable
            columns={columns}
            data={rows}
            isLoading={isPending}
            searchKeys={['title', 'slug', 'id', 'tagsText', 'client_name', 'authorName']}
            searchPlaceholder={kind === 'portfolio' ? 'Search case studies…' : `Search ${cfg.noun.toLowerCase()}s…`}
            filters={[
                ...(scope === 'admin'
                    ? [
                          {
                              columnId: 'authorKey',
                              label: 'Sellers',
                              render: ({ value, onChange }) => (
                                  <SellerFilter valueKey="username" value={value} onChange={onChange} />
                              ),
                          },
                      ]
                    : []),
                {
                    columnId: 'statusLabel',
                    label: 'Statuses',
                    options: [
                        { value: 'Published', label: 'Published' },
                        { value: 'Draft', label: 'Draft' },
                    ],
                },
            ]}
            initialSorting={[{ id: 'date', desc: true }]}
            empty={
                <EmptyState
                    icon={kind === 'portfolio' ? Briefcase : BookOpen}
                    title={kind === 'portfolio' ? 'No case studies yet' : `No ${cfg.noun.toLowerCase()}s yet`}
                    description={
                        kind === 'portfolio'
                            ? 'Case studies appear on the public portfolio once published.'
                            : 'Posts appear on the public blog once published.'
                    }
                >
                    <Button asChild size="sm" className="mt-2">
                        <Link href={cfg.newHref}>
                            <Plus />
                            New {noun}
                        </Link>
                    </Button>
                </EmptyState>
            }
            getRowId={(row) => String(row.id)}
        />
    );
}
