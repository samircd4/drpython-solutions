'use client';

import { useMemo, useState } from 'react';
import { Heart, Search, SlidersHorizontal, X } from 'lucide-react';
import { getFullMediaUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@/components/ui/sheet';
import Reveal from '@/components/site/Reveal';
import ShareModal from '@/components/ShareModal';
import ServiceCard from './ServiceCard';
import ServiceFilters from './ServiceFilters';
import { usePublicServices, useSavedServices } from '@/hooks/usePublicServices';
import {
    DEFAULT_FILTERS,
    categoriesOf,
    filterServices,
    isDefaultFilters,
    serviceHref,
    serviceImages,
} from '@/lib/service-utils';

function GridSkeleton() {
    return (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card">
                    <Skeleton className="aspect-[16/10] rounded-none" />
                    <div className="space-y-3 p-5">
                        <Skeleton className="h-5 w-24" />
                        <Skeleton className="h-6 w-full" />
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="mt-6 h-6 w-20" />
                    </div>
                </div>
            ))}
        </div>
    );
}

function EmptyState({ saved, onAction }) {
    return (
        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
            {saved ? <Heart className="mx-auto size-8 text-brand-ink" aria-hidden="true" /> : null}
            <p className="mx-auto mt-4 max-w-md text-lg font-semibold text-foreground">
                {saved ? 'Nothing saved yet' : 'No services match these filters'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
                {saved
                    ? 'Use the heart on any service to keep it here while you compare.'
                    : 'Try a wider budget or delivery time, or clear the search.'}
            </p>
            <Button variant="outline" className="mt-6 h-11" onClick={onAction}>
                {saved ? 'Browse all services' : 'Clear filters'}
            </Button>
        </div>
    );
}

/** /services catalogue: All / Saved tabs, search, filters, card grid. */
export default function ServiceCatalog() {
    const { data: services = [], isPending, isError, refetch, isFetching } = usePublicServices();
    const saved = useSavedServices({ syncFromServer: true });
    const [view, setView] = useState('all');
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [sharing, setSharing] = useState(null);

    const categories = useMemo(() => categoriesOf(services), [services]);
    const results = useMemo(
        () => filterServices(services, { search, filters, savedIds: view === 'saved' ? saved.ids : null }),
        [services, search, filters, view, saved.ids],
    );
    const activeFilterCount = Object.keys(DEFAULT_FILTERS).filter((k) => filters[k] !== DEFAULT_FILTERS[k]).length;

    const clearAll = () => {
        setSearch('');
        setFilters(DEFAULT_FILTERS);
    };

    return (
        <div>
            <Tabs value={view} onValueChange={setView} className="gap-6">
                <div className="flex flex-col gap-4 md:flex-row md:items-center">
                    <TabsList className="h-11 w-full bg-card p-1 ring-1 ring-border md:w-auto">
                        <TabsTrigger value="all" className="h-9 px-4">
                            All services
                            <span className="ml-1.5 font-mono text-xs text-muted-foreground">{services.length}</span>
                        </TabsTrigger>
                        <TabsTrigger value="saved" className="h-9 px-4">
                            Saved
                            <span className="ml-1.5 font-mono text-xs text-muted-foreground">{saved.count}</span>
                        </TabsTrigger>
                    </TabsList>

                    <div className="flex flex-1 gap-3">
                        <div className="relative flex-1">
                            <Search
                                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                                aria-hidden="true"
                            />
                            <Input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search services"
                                aria-label="Search services"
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

                        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                            <SheetTrigger asChild>
                                <Button variant="outline" className="h-11 gap-2 bg-card lg:hidden">
                                    <SlidersHorizontal className="size-4" aria-hidden="true" />
                                    Filters
                                    {activeFilterCount ? (
                                        <span className="font-mono text-xs text-brand-ink">{activeFilterCount}</span>
                                    ) : null}
                                </Button>
                            </SheetTrigger>
                            <SheetContent side="bottom" className="theme-light max-h-[85dvh] overflow-y-auto bg-background text-foreground">
                                <SheetHeader>
                                    <SheetTitle>Filters</SheetTitle>
                                    <SheetDescription>Narrow the list by price, delivery or category.</SheetDescription>
                                </SheetHeader>
                                <ServiceFilters
                                    stacked
                                    className="px-4"
                                    filters={filters}
                                    onChange={setFilters}
                                    categories={categories}
                                />
                                <SheetFooter className="flex-row gap-3">
                                    <Button
                                        variant="outline"
                                        className="h-11 flex-1"
                                        onClick={() => setFilters(DEFAULT_FILTERS)}
                                        disabled={isDefaultFilters(filters)}
                                    >
                                        Reset
                                    </Button>
                                    <Button className="h-11 flex-1" onClick={() => setSheetOpen(false)}>
                                        Show {results.length} result{results.length === 1 ? '' : 's'}
                                    </Button>
                                </SheetFooter>
                            </SheetContent>
                        </Sheet>
                    </div>
                </div>

                <div className="hidden items-end gap-3 lg:flex">
                    <ServiceFilters className="flex-1" filters={filters} onChange={setFilters} categories={categories} />
                    <Button
                        variant="ghost"
                        className="h-11"
                        onClick={() => setFilters(DEFAULT_FILTERS)}
                        disabled={isDefaultFilters(filters)}
                    >
                        Reset
                    </Button>
                </div>

                <TabsContent value={view} className="mt-2">
                    {isError ? (
                        <Alert variant="destructive">
                            <AlertTitle>Services couldn&apos;t load</AlertTitle>
                            <AlertDescription>
                                <p>Check your connection and try again.</p>
                                <Button
                                    variant="outline"
                                    className="mt-3 h-11"
                                    onClick={() => refetch()}
                                    disabled={isFetching}
                                >
                                    Try again
                                </Button>
                            </AlertDescription>
                        </Alert>
                    ) : isPending ? (
                        <GridSkeleton />
                    ) : (
                        <>
                            <p className="mb-5 text-sm text-muted-foreground" aria-live="polite">
                                <span className="font-mono font-medium text-foreground">{results.length}</span>{' '}
                                {view === 'saved' ? 'saved ' : ''}service{results.length === 1 ? '' : 's'}
                                {search ? (
                                    <>
                                        {' '}
                                        for “<span className="text-foreground">{search}</span>”
                                    </>
                                ) : null}
                            </p>
                            {results.length ? (
                                <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                                    {results.map((s, i) => (
                                        <Reveal as="li" key={s.id} delay={Math.min(i, 6) * 0.05}>
                                            <ServiceCard
                                                service={s}
                                                priority={i < 3}
                                                saved={saved.isSaved(s.id)}
                                                onToggleSave={saved.toggle}
                                                onShare={setSharing}
                                            />
                                        </Reveal>
                                    ))}
                                </ul>
                            ) : (
                                <EmptyState
                                    saved={view === 'saved' && saved.count === 0}
                                    onAction={view === 'saved' && saved.count === 0 ? () => setView('all') : clearAll}
                                />
                            )}
                        </>
                    )}
                </TabsContent>
            </Tabs>

            <ShareModal
                isOpen={Boolean(sharing)}
                onClose={() => setSharing(null)}
                title={sharing?.title}
                description={sharing?.description}
                url={sharing && typeof window !== 'undefined' ? `${window.location.origin}${serviceHref(sharing)}` : ''}
                category={sharing?.category}
                image={sharing ? serviceImages(sharing, getFullMediaUrl)[0] : undefined}
            />
        </div>
    );
}
