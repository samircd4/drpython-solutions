'use client';

import { useMemo, useState } from 'react';
import { Eye, EyeOff, MessageSquare, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import { useAdminComments, useDeleteComment, useSetCommentApproved } from '@/hooks/useAdminCms';
import { cn } from '@/lib/utils';

const formatWhen = (iso) =>
    iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

/** Top-level comments, newest first, each followed by its replies (oldest first). */
function thread(comments) {
    const byParent = new Map();
    for (const c of comments) {
        const key = c.parent ?? 'root';
        if (!byParent.has(key)) byParent.set(key, []);
        byParent.get(key).push(c);
    }
    const out = [];
    const walk = (parent, depth) => {
        const list = [...(byParent.get(parent) ?? [])].sort((a, b) =>
            depth === 0 ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at),
        );
        for (const c of list) {
            out.push({ ...c, depth });
            walk(c.id, depth + 1);
        }
    };
    walk('root', 0);
    // Replies whose parent is missing still show, at the top level.
    const seen = new Set(out.map((c) => c.id));
    for (const c of comments) if (!seen.has(c.id)) out.push({ ...c, depth: 0 });
    return out;
}

function CommentRow({ comment, onToggle, onDelete, busy }) {
    const hidden = !comment.is_approved;
    return (
        <li className={cn('space-y-2 rounded-md border border-border p-3', comment.depth > 0 && 'ml-6', hidden && 'bg-muted/40')}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-medium text-foreground">{comment.author_name}</span>
                {comment.author_email && <span className="text-xs text-muted-foreground">{comment.author_email}</span>}
                {comment.depth > 0 && <Badge variant="outline">Reply</Badge>}
                {hidden && <Badge variant="secondary">Hidden</Badge>}
                <span className="ml-auto text-xs text-muted-foreground">{formatWhen(comment.created_at)}</span>
            </div>
            <p className={cn('text-sm whitespace-pre-wrap text-foreground', hidden && 'text-muted-foreground')}>{comment.content}</p>
            <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onToggle(comment)} disabled={busy}>
                    {hidden ? <Eye /> : <EyeOff />}
                    {hidden ? 'Show' : 'Hide'}
                </Button>
                <Button type="button" variant="ghost" size="sm" className="text-destructive dark:text-red-400" onClick={() => onDelete(comment)} disabled={busy}>
                    <Trash2 />
                    Delete
                </Button>
            </div>
        </li>
    );
}

/** Moderate one post's comments: hide/show (optimistic) and delete (with confirmation). */
export default function CommentsSheet({ post, open, onOpenChange }) {
    const postId = post?.id;
    const { data, isPending, isError, error, refetch } = useAdminComments(open ? postId : null);
    const toggle = useSetCommentApproved(postId);
    const del = useDeleteComment(postId);
    const [toDelete, setToDelete] = useState(null);
    const rows = useMemo(() => thread(data ?? []), [data]);
    const hiddenCount = rows.filter((c) => !c.is_approved).length;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="w-full gap-0 sm:max-w-lg">
                <SheetHeader className="border-b border-border pr-12">
                    <SheetTitle>Comments</SheetTitle>
                    <SheetDescription>
                        {post ? `${post.title}` : ''}
                        {data ? ` · ${rows.length} total${hiddenCount ? `, ${hiddenCount} hidden` : ''}` : ''}
                    </SheetDescription>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto p-4">
                    {isPending ? (
                        <div className="space-y-3" aria-busy="true" aria-label="Loading comments">
                            <Skeleton className="h-24" />
                            <Skeleton className="h-24" />
                        </div>
                    ) : isError ? (
                        <ErrorState title="Could not load comments" error={error} onRetry={refetch} />
                    ) : rows.length === 0 ? (
                        <EmptyState icon={MessageSquare} title="No comments yet" description="Comments readers leave on this post show up here." />
                    ) : (
                        <>
                            <p className="mb-3 text-xs text-muted-foreground">
                                Comments go live as soon as they&apos;re posted. Hidden ones disappear from the public post.
                            </p>
                            <ul className="space-y-2" aria-label="Comments">
                                {rows.map((c) => (
                                    <CommentRow
                                        key={c.id}
                                        comment={c}
                                        busy={del.isPending}
                                        onToggle={(x) => toggle.mutate({ id: x.id, is_approved: !x.is_approved })}
                                        onDelete={setToDelete}
                                    />
                                ))}
                            </ul>
                        </>
                    )}
                </div>
                <ConfirmDialog
                    open={Boolean(toDelete)}
                    onOpenChange={(o) => !o && setToDelete(null)}
                    title="Delete this comment?"
                    description={
                        toDelete
                            ? `The comment by ${toDelete.author_name}${rows.some((c) => c.parent === toDelete.id) ? ' and its replies are' : ' is'} removed for good.`
                            : undefined
                    }
                    confirmLabel="Delete comment"
                    pending={del.isPending}
                    onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
                />
            </SheetContent>
        </Sheet>
    );
}
