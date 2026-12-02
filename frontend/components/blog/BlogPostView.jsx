'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Bookmark, Eye, Heart, Share2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFullMediaUrl } from '@/lib/api';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import ImageGallery from '@/components/content/ImageGallery';
import Markdown from '@/components/content/Markdown';
import PublicPage from '@/components/site/PublicPage';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import NextStep from '@/components/public/NextStep';
import ShareModal from '@/components/ShareModal';
import CommentThread from './CommentThread';
import PostCard from './PostCard';
import { usePostReactions, usePublicBlogPost, usePublicBlogPosts } from '@/hooks/usePublicBlog';
import { formatPostDate, postTags } from '@/lib/blog-utils';
import { contentCover, contentGallery } from '@/lib/content-images';

function PostSkeleton() {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 md:pt-40" aria-busy="true" aria-label="Loading post">
                <div className="mx-auto max-w-3xl">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="mt-6 h-12 w-full" />
                    <Skeleton className="mt-3 h-12 w-2/3" />
                    <Skeleton className="mt-10 h-64 w-full rounded-2xl" />
                </div>
            </Section>
        </PublicPage>
    );
}

function NotFound({ notFound }) {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 md:pt-40">
                <div className="max-w-xl">
                    <p className="font-mono text-sm text-brand-ink">{notFound ? '404' : 'Error'}</p>
                    <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight md:text-5xl">
                        {notFound ? 'This post isn’t available' : 'This post couldn’t load'}
                    </h1>
                    <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                        {notFound ? 'It may have been renamed or unpublished.' : 'Check your connection and reload the page.'}
                    </p>
                    <Button asChild className="mt-8 h-11 gap-2">
                        <Link href="/blog">
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            All posts
                        </Link>
                    </Button>
                </div>
            </Section>
        </PublicPage>
    );
}

export default function BlogPostView({ slug, initialPost }) {
    const { data: post, isPending, isError, error } = usePublicBlogPost(slug, initialPost);
    const { data: all = [] } = usePublicBlogPosts();
    const reactions = usePostReactions(post);
    const [shareOpen, setShareOpen] = useState(false);

    const more = useMemo(() => (post ? all.filter((p) => p.id !== post.id).slice(0, 2) : []), [all, post]);

    if (isPending) return <PostSkeleton />;
    if (isError || !post) return <NotFound notFound={error?.status === 404 || !post} />;

    const tags = postTags(post);
    const image = contentCover(post, getFullMediaUrl);
    const gallery = contentGallery(post, getFullMediaUrl, image);
    const date = formatPostDate(post.published_at || post.created_at);
    const author = post.author_username || 'Dr Python';

    return (
        <PublicPage>
            <article>
                <Section containerClassName="pt-28 pb-16 md:pt-36 md:pb-20">
                    <div className="mx-auto max-w-3xl">
                        <Link
                            href="/blog"
                            className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            Journal
                        </Link>

                        {tags.length ? (
                            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Topics">
                                {tags.map((t) => (
                                    <li key={t}>
                                        <Badge variant="secondary" className="font-mono font-normal">
                                            {t}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        ) : null}

                        <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-balance md:text-5xl">
                            {post.title}
                        </h1>

                        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                            <span className="flex items-center gap-2">
                                <Avatar className="size-8">
                                    <AvatarFallback className="bg-accent text-xs font-semibold text-brand-ink">
                                        {author.slice(0, 1).toUpperCase()}
                                    </AvatarFallback>
                                </Avatar>
                                <span className="font-medium text-foreground">{author}</span>
                            </span>
                            {date ? <time dateTime={post.published_at || post.created_at}>{date}</time> : null}
                            {post.read_time_minutes ? <span className="font-mono">{post.read_time_minutes} min read</span> : null}
                            {Number(post.views_count) > 0 ? (
                                <span className="flex items-center gap-1 font-mono">
                                    <Eye className="size-4" aria-hidden="true" />
                                    {Number(post.views_count).toLocaleString('en-US')}
                                    <span className="sr-only"> views</span>
                                </span>
                            ) : null}
                        </div>

                        <div className="mt-6 flex flex-wrap gap-2">
                            <Button
                                variant="outline"
                                className="h-11 gap-2 bg-card"
                                onClick={reactions.toggleLike}
                                aria-pressed={reactions.isLiked}
                            >
                                <Heart className={cn('size-4', reactions.isLiked && 'fill-current text-brand-ink')} aria-hidden="true" />
                                {reactions.isLiked ? 'Liked' : 'Like'}
                                <span className="font-mono text-xs text-muted-foreground">{reactions.likesCount}</span>
                            </Button>
                            <Button
                                variant="outline"
                                className="h-11 gap-2 bg-card"
                                onClick={reactions.toggleSave}
                                aria-pressed={reactions.isSaved}
                            >
                                <Bookmark className={cn('size-4', reactions.isSaved && 'fill-current text-brand-ink')} aria-hidden="true" />
                                {reactions.isSaved ? 'Saved' : 'Save'}
                            </Button>
                            <Button variant="outline" className="h-11 gap-2 bg-card" onClick={() => setShareOpen(true)}>
                                <Share2 className="size-4" aria-hidden="true" />
                                Share
                            </Button>
                        </div>
                    </div>

                    {image ? (
                        <div className="relative mx-auto mt-12 aspect-[16/8] max-w-5xl overflow-hidden rounded-2xl border border-border bg-muted">
                            <Image src={image} alt="" fill unoptimized priority sizes="(min-width: 1024px) 1024px, 100vw" className="object-cover" />
                        </div>
                    ) : null}

                    <Markdown className="mx-auto mt-12 max-w-3xl" pageTitle={post.title}>
                        {post.content_markdown}
                    </Markdown>

                    {gallery.length ? (
                        <section aria-labelledby="post-gallery" className="mx-auto mt-16 max-w-3xl">
                            <h2 id="post-gallery" className="mb-4 text-2xl font-semibold tracking-tight text-foreground">
                                Gallery
                            </h2>
                            <ImageGallery images={gallery} title={post.title} />
                        </section>
                    ) : null}
                </Section>
            </article>

            <Section id="comments" tone="muted">
                <SectionHeading label="Discussion" title="Comments" />
                <div className="mt-10">
                    <CommentThread slug={slug} />
                </div>
            </Section>

            {more.length ? (
                <Section>
                    <SectionHeading label="Keep reading" title="More from the journal" />
                    <ul className="mt-12 grid gap-6 md:grid-cols-2">
                        {more.map((p, i) => (
                            <Reveal as="li" key={p.id ?? p.slug} delay={i * 0.05} className="flex">
                                <PostCard post={p} />
                            </Reveal>
                        ))}
                    </ul>
                </Section>
            ) : null}

            <NextStep
                tone={more.length ? 'muted' : 'paper'}
                title="Have a problem like this one?"
                primary={{ href: '/start-project', label: 'Start a project' }}
                secondary={{ href: '/services', label: 'See fixed-price services' }}
            >
                Describe it in your own words. You&apos;ll get questions or a first scope and a fixed price.
            </NextStep>

            <ShareModal
                isOpen={shareOpen}
                onClose={() => setShareOpen(false)}
                title={post.title}
                description={post.title}
                url={typeof window !== 'undefined' ? window.location.href : ''}
                category={tags[0]}
                image={image || undefined}
            />
        </PublicPage>
    );
}
