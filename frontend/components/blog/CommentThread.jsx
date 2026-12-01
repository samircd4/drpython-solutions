'use client';

import { useState } from 'react';
import { CornerDownRight, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import CommentForm from './CommentForm';
import { useBlogComments } from '@/hooks/usePublicBlog';
import { countComments, formatPostDate } from '@/lib/blog-utils';

const MAX_DEPTH = 3;

function initials(name = '') {
    return name
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || '?';
}

function Comment({ comment, slug, depth }) {
    const [replying, setReplying] = useState(false);
    const [showReplies, setShowReplies] = useState(true);
    const replies = comment.replies ?? [];
    // The API's ui-avatars placeholder is generic; prefer our own initials fallback.
    const avatar = comment.author_avatar_url && !comment.author_avatar_url.includes('ui-avatars.com')
        ? getFullAvatarUrl(comment.author_avatar_url)
        : null;

    return (
        <li className={cn(depth > 0 && 'border-l-2 border-border pl-4 md:pl-6')}>
            <article className="py-5" aria-label={`Comment by ${comment.author_name}`}>
                <header className="flex items-center gap-3">
                    <Avatar className="size-9">
                        {avatar ? <AvatarImage src={avatar} alt="" /> : null}
                        <AvatarFallback className="bg-accent text-xs font-semibold text-brand-ink">{initials(comment.author_name)}</AvatarFallback>
                    </Avatar>
                    <div>
                        <p className="font-semibold text-foreground">{comment.author_name}</p>
                        {comment.created_at ? (
                            <time dateTime={comment.created_at} className="text-sm text-muted-foreground">
                                {formatPostDate(comment.created_at)}
                            </time>
                        ) : null}
                    </div>
                </header>
                <p className="mt-3 max-w-prose whitespace-pre-line break-words leading-relaxed text-foreground">{comment.content}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                    {depth < MAX_DEPTH ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-9 gap-1.5 px-2 text-brand-ink"
                            onClick={() => setReplying((r) => !r)}
                            aria-expanded={replying}
                        >
                            <CornerDownRight className="size-4" aria-hidden="true" />
                            Reply
                        </Button>
                    ) : null}
                    {replies.length ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-9 px-2 text-muted-foreground"
                            onClick={() => setShowReplies((s) => !s)}
                            aria-expanded={showReplies}
                        >
                            {showReplies ? 'Hide replies' : `Show ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                        </Button>
                    ) : null}
                </div>
                {replying ? (
                    <div className="mt-4 rounded-xl border border-border bg-card p-4">
                        <CommentForm
                            slug={slug}
                            parentId={comment.id}
                            onDone={() => setReplying(false)}
                            onCancel={() => setReplying(false)}
                        />
                    </div>
                ) : null}
            </article>
            {replies.length && showReplies ? (
                <ul>
                    {replies.map((r) => (
                        <Comment key={r.id} comment={r} slug={slug} depth={depth + 1} />
                    ))}
                </ul>
            ) : null}
        </li>
    );
}

export default function CommentThread({ slug }) {
    const { data: comments = [], isPending, isError } = useBlogComments(slug);
    const total = countComments(comments);

    return (
        <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
                <h3 className="text-lg font-semibold tracking-tight">Leave a comment</h3>
                <p className="mt-1 text-muted-foreground">Questions about the post are welcome.</p>
                <div className="mt-6 rounded-2xl border border-border bg-card p-6">
                    <CommentForm slug={slug} />
                </div>
            </div>
            <div className="lg:col-span-7">
                <h3 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                    <MessageSquare className="size-5 text-brand-ink" aria-hidden="true" />
                    {isPending ? 'Comments' : `${total} comment${total === 1 ? '' : 's'}`}
                </h3>
                {isPending ? (
                    <div className="mt-6 space-y-4" aria-hidden="true">
                        <Skeleton className="h-24 rounded-xl" />
                        <Skeleton className="h-24 rounded-xl" />
                    </div>
                ) : isError ? (
                    <p className="mt-6 text-muted-foreground">Comments couldn&apos;t load. Reload the page to try again.</p>
                ) : comments.length ? (
                    <ul className="mt-2 divide-y divide-border">
                        {comments.map((c) => (
                            <Comment key={c.id} comment={c} slug={slug} depth={0} />
                        ))}
                    </ul>
                ) : (
                    <p className="mt-6 text-muted-foreground">No comments yet. Be the first.</p>
                )}
            </div>
        </div>
    );
}
