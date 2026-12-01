'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { usePublicPortfolio } from '@/hooks/usePublicPortfolio';
import { cn } from '@/lib/utils';
import SectionHeading from '@/components/site/SectionHeading';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';

const MAX_ITEMS = 3;

function tagNames(project) {
    return (project.tags ?? []).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean);
}

function WorkItem({ project, featured }) {
    const href = `/portfolio/${encodeURIComponent(project.slug || project.id)}`;
    const tags = tagNames(project).slice(0, 4);
    // Fall back to a placeholder when the stored image URL is missing or broken.
    const [imageFailed, setImageFailed] = useState(false);
    const showImage = project.cover_image_url && !imageFailed;

    return (
        <Link
            href={href}
            className={cn(
                'group flex w-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                featured && 'md:flex-row',
            )}
        >
            <div className={cn('relative aspect-16/10 overflow-hidden bg-muted', featured && 'md:aspect-auto md:w-7/12')}>
                {showImage ? (
                    <Image
                        src={project.cover_image_url}
                        alt=""
                        fill
                        unoptimized
                        sizes={featured ? '(min-width: 768px) 58vw, 100vw' : '(min-width: 768px) 50vw, 100vw'}
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                        onError={() => setImageFailed(true)}
                    />
                ) : (
                    <span className="absolute inset-0 grid place-items-center bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:32px_32px] p-6 text-center font-display text-2xl font-semibold text-muted-foreground">
                        {project.title}
                    </span>
                )}
            </div>

            <div className={cn('flex flex-1 flex-col p-6', featured && 'md:p-10')}>
                {project.category ? (
                    <p className="text-sm font-medium capitalize text-brand-ink">{String(project.category).replace(/_/g, ' ')}</p>
                ) : null}
                <h3
                    className={cn(
                        'mt-2 text-xl font-semibold tracking-tight text-foreground text-balance',
                        featured && 'md:text-3xl',
                    )}
                >
                    {project.title}
                </h3>
                {project.description ? (
                    <p className="mt-3 line-clamp-3 leading-relaxed text-muted-foreground">{project.description}</p>
                ) : null}
                {project.impact_metric ? (
                    <p className="mt-5 border-l-2 border-brand-ink pl-3 font-mono text-sm font-medium text-foreground">
                        {project.impact_metric}
                    </p>
                ) : null}
                {tags.length ? (
                    <div className="mt-6 flex flex-wrap gap-2">
                        {tags.map((t) => (
                            <Badge key={t} variant="secondary" className="font-mono font-normal">
                                {t}
                            </Badge>
                        ))}
                    </div>
                ) : null}
                <span className="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-semibold text-brand-ink">
                    Read the case study
                    <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
            </div>
        </Link>
    );
}

function WorkSkeleton() {
    return (
        <div className="grid gap-6 md:grid-cols-2" aria-busy="true" aria-label="Loading projects">
            <Skeleton className="h-80 rounded-2xl md:col-span-2" />
            <Skeleton className="h-96 rounded-2xl" />
            <Skeleton className="h-96 rounded-2xl" />
        </div>
    );
}

function WorkMessage({ children }) {
    return (
        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
            <p className="text-muted-foreground">{children}</p>
            <Button asChild variant="outline" className="mt-6 h-11 px-5">
                <Link href="/portfolio">Open the portfolio</Link>
            </Button>
        </div>
    );
}

export default function HomeFeaturedWork() {
    const { data: projects = [], isPending, isError } = usePublicPortfolio();
    const items = projects.slice(0, MAX_ITEMS);

    let body;
    if (isPending) body = <WorkSkeleton />;
    else if (isError) body = <WorkMessage>We couldn&apos;t load projects just now.</WorkMessage>;
    else if (!items.length) body = <WorkMessage>Case studies are being written up.</WorkMessage>;
    else
        body = (
            <div className="grid gap-6 md:grid-cols-2">
                {items.map((p, i) => (
                    <Reveal key={p.id ?? p.slug ?? i} delay={i * 0.05} className={cn('flex', i === 0 && 'md:col-span-2')}>
                        <WorkItem project={p} featured={i === 0} />
                    </Reveal>
                ))}
            </div>
        );

    return (
        <Section id="work" tone="muted">
            <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
                <SectionHeading index="03" label="Work" title="Recent projects">
                    A few things we&apos;ve shipped, with what they replaced and what changed.
                </SectionHeading>
                <Button asChild variant="outline" className="h-11 self-start bg-card px-5 md:self-auto">
                    <Link href="/portfolio">All projects</Link>
                </Button>
            </div>
            {body}
        </Section>
    );
}
