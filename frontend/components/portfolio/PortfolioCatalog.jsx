'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Reveal from '@/components/site/Reveal';
import ProjectCard from './ProjectCard';
import { usePublicPortfolio } from '@/hooks/usePublicPortfolio';
import { categoriesOf, categoryLabel } from '@/lib/portfolio-utils';

const ALL = 'all';

function GridSkeleton() {
    return (
        <div className="grid gap-6 md:grid-cols-2" aria-hidden="true">
            <Skeleton className="h-80 rounded-2xl md:col-span-2" />
            <Skeleton className="h-96 rounded-2xl" />
            <Skeleton className="h-96 rounded-2xl" />
        </div>
    );
}

/** /portfolio: category tabs + project grid. The first project in the view is featured. */
export default function PortfolioCatalog() {
    const { data: projects = [], isPending, isError, refetch, isFetching } = usePublicPortfolio();
    const [category, setCategory] = useState(ALL);

    const categories = useMemo(() => categoriesOf(projects), [projects]);
    const visible = useMemo(
        () => (category === ALL ? projects : projects.filter((p) => p.category === category)),
        [projects, category],
    );
    const count = (key) => (key === ALL ? projects.length : projects.filter((p) => p.category === key).length);

    if (isError) {
        return (
            <Alert variant="destructive">
                <AlertTitle>Projects couldn&apos;t load</AlertTitle>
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

    if (!projects.length) {
        return (
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
                <p className="text-lg font-semibold text-foreground">Case studies are being written up</p>
                <p className="mx-auto mt-2 max-w-md text-muted-foreground">
                    In the meantime, tell us what you need and we&apos;ll share relevant past work on a call.
                </p>
                <Button asChild variant="outline" className="mt-6 h-11">
                    <Link href="/start-project">Start a project</Link>
                </Button>
            </div>
        );
    }

    return (
        <Tabs value={category} onValueChange={setCategory} className="gap-8">
            {categories.length > 1 ? (
                // Scrolls sideways on small screens; the cut-off tab shows there is more, so no scrollbar.
                <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                    <TabsList className="h-11 bg-card p-1 ring-1 ring-border">
                        {[ALL, ...categories].map((key) => (
                            <TabsTrigger key={key} value={key} className="h-9 px-4">
                                {key === ALL ? 'All projects' : categoryLabel(key)}
                                <span className="ml-1.5 font-mono text-xs text-muted-foreground">{count(key)}</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>
            ) : null}

            <TabsContent value={category}>
                <ul className="grid gap-6 md:grid-cols-2">
                    {visible.map((p, i) => (
                        <Reveal
                            as="li"
                            key={p.id ?? p.slug ?? i}
                            delay={Math.min(i, 6) * 0.05}
                            className={cn('flex', i === 0 && visible.length > 1 && 'md:col-span-2')}
                        >
                            <ProjectCard project={p} featured={i === 0 && visible.length > 1} />
                        </Reveal>
                    ))}
                </ul>
            </TabsContent>
        </Tabs>
    );
}
