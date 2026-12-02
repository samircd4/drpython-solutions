import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFullMediaUrl } from '@/lib/api';
import { contentCover } from '@/lib/content-images';
import { formatPostDate, postExcerpt, postHref, postTags } from '@/lib/blog-utils';

/** Journal card. Text-first; shows the featured image only when the post has one. */
export default function PostCard({ post, featured = false }) {
    const tags = postTags(post);
    const image = contentCover(post, getFullMediaUrl);
    const date = formatPostDate(post.published_at || post.created_at);
    const excerpt = postExcerpt(post.content_markdown, featured ? 260 : 160);

    return (
        <Link
            href={postHref(post)}
            className={cn(
                'group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                featured && 'md:flex-row',
            )}
        >
            <div className={cn('relative aspect-16/9 overflow-hidden bg-muted', featured && 'md:aspect-auto md:w-5/12')}>
                {image ? (
                    <Image
                        src={image}
                        alt=""
                        fill
                        unoptimized
                        sizes="(min-width: 768px) 50vw, 100vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                ) : (
                    // No featured image yet: the same grid placeholder as portfolio cards, showing the topic.
                    <span
                        aria-hidden="true"
                        className="absolute inset-0 grid place-items-center bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:32px_32px] p-6 text-center"
                    >
                        <span className="font-display text-3xl font-semibold tracking-tight text-muted-foreground md:text-4xl">
                            {tags[0] || 'Journal'}
                        </span>
                    </span>
                )}
            </div>
            <div className={cn('flex flex-1 flex-col p-6', featured && 'md:p-10')}>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    {tags[0] ? <span className="font-medium text-brand-ink">{tags[0]}</span> : null}
                    {date ? <time dateTime={post.published_at || post.created_at}>{date}</time> : null}
                    {post.read_time_minutes ? <span className="font-mono">{post.read_time_minutes} min read</span> : null}
                </p>
                <h3 className={cn('mt-3 text-xl font-semibold tracking-tight text-foreground text-balance', featured && 'md:text-3xl')}>
                    {post.title}
                </h3>
                {excerpt ? <p className="mt-3 line-clamp-4 leading-relaxed text-muted-foreground">{excerpt}</p> : null}
                <span className="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-semibold text-brand-ink">
                    Read the post
                    <ArrowUpRight
                        className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        aria-hidden="true"
                    />
                </span>
            </div>
        </Link>
    );
}
