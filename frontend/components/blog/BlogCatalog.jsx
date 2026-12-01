'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import Reveal from '@/components/site/Reveal';
import PostCard from './PostCard';
import { usePublicBlogPosts } from '@/hooks/usePublicBlog';
import { filterPosts, tagCounts } from '@/lib/blog-utils';

function GridSkeleton() {
    return (
        <div className="grid gap-6 md:grid-cols-2" aria-hidden="true">
            <Skeleton className="h-64 rounded-2xl md:col-span-2" />
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
        </div>
    );
}

/** /blog: search, tag filter (toggle buttons) and the post grid. First post in the view is featured. */
export default function BlogCatalog() {
    const { data: posts = [], isPending, isError, refetch, isFetching } = usePublicBlogPosts();
    const [search, setSearch] = useState('');
    const [tag, setTag] = useState(null);

    const tags = useMemo(() => tagCounts(posts), [posts]);
    const visible = useMemo(() => filterPosts(posts, { tag, search }), [posts, tag, search]);

    if (isError) {
        return (
            <Alert variant="destructive">
                <AlertTitle>Posts couldn&apos;t load</AlertTitle>
                <AlertDescription>
                    <p>Check your connection and try again.</p>
                    <Button variant="outline" className="mt-3 h-11" onClick={() => refetch()} disabled={isFetching}>
                        Try again
                    </Button>
                </AlertDescription>
            </Alert>
        );
    }
    if (isPending) return <GridSkeleton />;
    if (!posts.length) {
        return (
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
                <p className="text-lg font-semibold text-foreground">No posts yet</p>
                <p className="mx-auto mt-2 max-w-md text-muted-foreground">The first write-ups are on their way.</p>
                <Button asChild variant="outline" className="mt-6 h-11">
                    <Link href="/portfolio">Read the case studies</Link>
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-center">
                <div className="relative md:w-80">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search posts"
                        aria-label="Search posts"
                        className="h-11 bg-card pr-11 pl-9 [&::-webkit-search-cancel-button]:hidden"
                    />
                    {search ? (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="absolute top-0 right-0 size-11"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                        >
                            <X className="size-4" aria-hidden="true" />
                        </Button>
                    ) : null}
                </div>

                {tags.length ? (
                    <ul className="flex flex-wrap gap-2" aria-label="Filter by topic">
                        {[{ tag: null, count: posts.length }, ...tags].map((t) => {
                            const active = tag === t.tag;
                            return (
                                <li key={t.tag ?? 'all'}>
                                    <Button
                                        type="button"
                                        variant={active ? 'default' : 'outline'}
                                        className={cn('h-11 gap-1.5', !active && 'bg-card')}
                                        aria-pressed={active}
                                        onClick={() => setTag(t.tag)}
                                    >
                                        {t.tag ?? 'All'}
                                        <span className={cn('font-mono text-xs', active ? 'opacity-80' : 'text-muted-foreground')}>{t.count}</span>
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                ) : null}
            </div>

            <p className="text-sm text-muted-foreground" aria-live="polite">
                <span className="font-mono font-medium text-foreground">{visible.length}</span> post{visible.length === 1 ? '' : 's'}
                {tag ? (
                    <>
                        {' '}
                        on <span className="text-foreground">{tag}</span>
                    </>
                ) : null}
            </p>

            {visible.length ? (
                <ul className="grid gap-6 md:grid-cols-2">
                    {visible.map((p, i) => (
                        <Reveal
                            as="li"
                            key={p.id ?? p.slug}
                            delay={Math.min(i, 6) * 0.05}
                            className={cn('flex', i === 0 && visible.length > 1 && 'md:col-span-2')}
                        >
                            <PostCard post={p} featured={i === 0 && visible.length > 1} />
                        </Reveal>
                    ))}
                </ul>
            ) : (
                <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
                    <p className="text-lg font-semibold text-foreground">No posts match</p>
                    <Button
                        variant="outline"
                        className="mt-6 h-11"
                        onClick={() => {
                            setSearch('');
                            setTag(null);
                        }}
                    >
                        Clear filters
                    </Button>
                </div>
            )}
        </div>
    );
}
