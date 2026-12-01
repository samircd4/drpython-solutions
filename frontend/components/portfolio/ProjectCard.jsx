'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFullMediaUrl } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { categoryLabel, projectCover, projectHref, projectTags } from '@/lib/portfolio-utils';

/**
 * Portfolio card used by the home page ("Recent projects") and /portfolio.
 * `featured` lays it out side by side from md up. Shows only real fields.
 */
export default function ProjectCard({ project, featured = false, headingLevel: Heading = 'h3' }) {
    const tags = projectTags(project).slice(0, 4);
    const cover = projectCover(project, getFullMediaUrl);
    // Fall back to a placeholder when the stored image URL is missing or broken.
    const [imageFailed, setImageFailed] = useState(false);
    const showImage = cover && !imageFailed;

    return (
        <Link
            href={projectHref(project)}
            className={cn(
                'group flex w-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                featured && 'md:flex-row',
            )}
        >
            <div className={cn('relative aspect-16/10 overflow-hidden bg-muted', featured && 'md:aspect-auto md:w-7/12')}>
                {showImage ? (
                    <Image
                        src={cover}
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
                    <p className="text-sm font-medium text-brand-ink">{categoryLabel(project.category)}</p>
                ) : null}
                <Heading
                    className={cn(
                        'mt-2 text-xl font-semibold tracking-tight text-foreground text-balance',
                        featured && 'md:text-3xl',
                    )}
                >
                    {project.title}
                </Heading>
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
                    <ArrowUpRight
                        className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        aria-hidden="true"
                    />
                </span>
            </div>
        </Link>
    );
}
