'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { usePublicPortfolio } from '@/hooks/usePublicPortfolio';
import { cn } from '@/lib/utils';
import ProjectCard from '@/components/portfolio/ProjectCard';
import SectionHeading from '@/components/site/SectionHeading';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';

const MAX_ITEMS = 3;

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
                        <ProjectCard project={p} featured={i === 0} />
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
