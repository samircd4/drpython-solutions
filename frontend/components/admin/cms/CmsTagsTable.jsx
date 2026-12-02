'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, GitMerge, Loader2, Pencil, Tags, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import DataTable, { SortHeader } from '@/components/admin/DataTable';
import RowActions from '@/components/admin/RowActions';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { useAdminTags, useDeleteTag, useMergeTag, useRenameTag } from '@/hooks/useAdminCms';
import { tagNameSchema } from '@/lib/schemas/cms';
import { cn } from '@/lib/utils';

const usage = (t) => Number(t.portfolio_count || 0) + Number(t.blog_count || 0);
const entries = (n) => (n === 1 ? '1 entry' : `${n} entries`);

function RenameDialog({ tag, onOpenChange }) {
    const rename = useRenameTag();
    const form = useForm({ resolver: zodResolver(tagNameSchema), values: { name: tag?.name ?? '' } });
    const close = (next) => !rename.isPending && onOpenChange(next);
    const onSubmit = ({ name }) =>
        rename.mutate(
            { id: tag.id, name },
            {
                onSuccess: () => onOpenChange(false),
                onError: (err) => {
                    const msg = err?.data?.name;
                    if (msg) form.setError('name', { message: Array.isArray(msg) ? msg[0] : String(msg) });
                },
            },
        );
    return (
        <Dialog open={Boolean(tag)} onOpenChange={close}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Rename tag</DialogTitle>
                    <DialogDescription>Every case study and post with this tag shows the new name.</DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name</FormLabel>
                                    <FormControl>
                                        <Input className="h-9" autoFocus disabled={rename.isPending} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => close(false)} disabled={rename.isPending}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={rename.isPending}>
                                {rename.isPending && <Loader2 className="animate-spin" />}
                                Rename
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

function MergeDialog({ tag, tags, onOpenChange }) {
    const merge = useMergeTag();
    const [target, setTarget] = useState(null);
    const options = tags.filter((t) => t.id !== tag?.id);
    const close = (next) => {
        if (merge.isPending) return;
        if (!next) setTarget(null);
        onOpenChange(next);
    };
    return (
        <Dialog open={Boolean(tag)} onOpenChange={close}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Merge &ldquo;{tag?.name}&rdquo;</DialogTitle>
                    <DialogDescription>
                        {tag ? `${entries(usage(tag))} move to the tag you pick, then "${tag.name}" is deleted.` : ''}
                    </DialogDescription>
                </DialogHeader>
                <Command className="rounded-md border border-border">
                    <CommandInput placeholder="Find the tag to keep…" />
                    <CommandList className="max-h-60">
                        <CommandEmpty>No other tags.</CommandEmpty>
                        <CommandGroup>
                            {options.map((t) => (
                                <CommandItem key={t.id} value={t.name} onSelect={() => setTarget(t)}>
                                    <Check className={cn(target?.id === t.id ? 'opacity-100' : 'opacity-0')} />
                                    {t.name}
                                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">{usage(t)}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => close(false)} disabled={merge.isPending}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={!target || merge.isPending}
                        onClick={() => merge.mutate({ id: tag.id, into: target.id }, { onSuccess: () => close(false) })}
                    >
                        {merge.isPending && <Loader2 className="animate-spin" />}
                        {target ? `Merge into "${target.name}"` : 'Pick a tag'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Tags tab: usage counts, rename, merge into another tag, delete. */
export default function CmsTagsTable() {
    const { data, isPending, isError, error, refetch } = useAdminTags();
    const del = useDeleteTag();
    const [renaming, setRenaming] = useState(null);
    const [merging, setMerging] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const rows = useMemo(() => (data ?? []).map((t) => ({ ...t, total: usage(t) })), [data]);

    const columns = useMemo(
        () => [
            {
                accessorKey: 'name',
                header: ({ column }) => <SortHeader column={column}>Tag</SortHeader>,
                cell: ({ getValue }) => <span className="font-medium text-foreground">{getValue()}</span>,
            },
            {
                accessorKey: 'portfolio_count',
                header: ({ column }) => <SortHeader column={column}>Case studies</SortHeader>,
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) => <span className="tabular-nums">{getValue() ?? 0}</span>,
            },
            {
                accessorKey: 'blog_count',
                header: ({ column }) => <SortHeader column={column}>Posts</SortHeader>,
                meta: { className: 'hidden sm:table-cell' },
                cell: ({ getValue }) => <span className="tabular-nums">{getValue() ?? 0}</span>,
            },
            {
                accessorKey: 'total',
                header: ({ column }) => <SortHeader column={column}>Used</SortHeader>,
                cell: ({ getValue }) =>
                    getValue() ? (
                        <span className="tabular-nums">{getValue()}</span>
                    ) : (
                        <span className="text-muted-foreground">Unused</span>
                    ),
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Actions</span>,
                meta: { className: 'w-12 text-right' },
                cell: ({ row }) => {
                    const t = row.original;
                    return (
                        <RowActions label={`Actions for tag ${t.name}`}>
                            <DropdownMenuItem onSelect={() => setRenaming(t)}>
                                <Pencil />
                                Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setMerging(t)}>
                                <GitMerge />
                                Merge into…
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(t)}>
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

    if (isError) return <ErrorState title="Could not load tags" error={error} onRetry={refetch} />;

    return (
        <>
            <DataTable
                columns={columns}
                data={rows}
                isLoading={isPending}
                searchKeys={['name']}
                searchPlaceholder="Search tags…"
                initialSorting={[{ id: 'total', desc: true }]}
                empty={
                    <EmptyState icon={Tags} title="No tags yet" description="Tags are created when you add them to a case study or post." />
                }
                getRowId={(row) => String(row.id)}
            />
            <RenameDialog tag={renaming} onOpenChange={(o) => !o && setRenaming(null)} />
            <MergeDialog tag={merging} tags={rows} onOpenChange={(o) => !o && setMerging(null)} />
            <ConfirmDialog
                open={Boolean(deleting)}
                onOpenChange={(o) => !o && setDeleting(null)}
                title={`Delete the tag "${deleting?.name ?? ''}"?`}
                description={
                    deleting
                        ? deleting.total
                            ? `It is removed from ${entries(deleting.total)}. The entries themselves stay. To keep them tagged, merge it into another tag instead.`
                            : "It isn't used anywhere."
                        : undefined
                }
                confirmLabel="Delete tag"
                pending={del.isPending}
                onConfirm={() => del.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
            />
        </>
    );
}
