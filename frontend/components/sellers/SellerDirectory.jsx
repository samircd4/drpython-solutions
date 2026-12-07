'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import Reveal from '@/components/site/Reveal';
import SellerCard from './SellerCard';
import { usePublicSellerFacets, usePublicSellers } from '@/hooks/usePublicSellers';
import {
    ANY_LEVEL,
    DEFAULT_SELLER_SORT,
    SELLER_SORTS,
    parseSellerFilters,
    sellerFiltersToQuery,
} from '@/lib/seller-utils';

const SEARCH_DELAY_MS = 300;
const SKILLS_SHOWN = 12;

/**
 * Keep the filters in the address bar without a navigation. State must be null: copying
 * window.history.state (Next's `__NA` marker) makes Next skip the useSearchParams update.
 */
function writeQuery(filters) {
    const qs = sellerFiltersToQuery(filters);
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
}

function GridSkeleton() {
    return (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="rounded-2xl border border-border bg-card p-6">
                    <div className="flex items-center gap-4">
                        <Skeleton className="size-14 rounded-full" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-5 w-32" />
                            <Skeleton className="h-3 w-20" />
                        </div>
                    </div>
                    <Skeleton className="mt-5 h-4 w-full" />
                    <Skeleton className="mt-2 h-4 w-2/3" />
                    <Skeleton className="mt-8 h-5 w-40" />
                </div>
            ))}
        </div>
    );
}

/** /sellers: search, skill chips, level and sort, all mirrored in the URL (?q=&skill=&level=&sort=). */
export default function SellerDirectory() {
    const uid = useId();
    const params = useSearchParams();
    const [filters, setFilters] = useState(() => parseSellerFilters(params));
    const [searchInput, setSearchInput] = useState(filters.search);

    // Debounce typing into the search filter.
    useEffect(() => {
        const t = setTimeout(() => {
            setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }));
        }, SEARCH_DELAY_MS);
        return () => clearTimeout(t);
    }, [searchInput]);

    useEffect(() => {
        writeQuery(filters);
    }, [filters]);

    const { data: sellers = [], isPending, isError, isFetching, refetch } = usePublicSellers(filters);
    const { data: facets } = usePublicSellerFacets();
    const skills = (facets?.skills ?? []).slice(0, SKILLS_SHOWN).map((s) => s.name);
    // Keep a skill from the URL selectable even when it's not in the top list.
    if (filters.skill && !skills.includes(filters.skill)) skills.unshift(filters.skill);
    const levels = facets?.levels ?? [];

    const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));
    const filtered = Boolean(filters.search || filters.skill || filters.level);
    const clearAll = () => {
        setSearchInput('');
        setFilters({ search: '', skill: '', level: '', ordering: filters.ordering || DEFAULT_SELLER_SORT });
    };

    return (
        <div className="space-y-6">
            <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
                <div className="grid gap-1.5">
                    <Label htmlFor={`${uid}-q`} className="text-xs font-medium text-muted-foreground">
                        Search
                    </Label>
                    <div className="relative">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <Input
                            id={`${uid}-q`}
                            type="search"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Name, skill or specialty"
                            maxLength={100}
                            className="h-11 bg-card pr-11 pl-9 [&::-webkit-search-cancel-button]:hidden"
                        />
                        {searchInput ? (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute top-0 right-0 size-11"
                                onClick={() => setSearchInput('')}
                                aria-label="Clear search"
                            >
                                <X className="size-4" aria-hidden="true" />
                            </Button>
                        ) : null}
                    </div>
                </div>

                <div className="grid gap-1.5 md:w-48">
                    <Label htmlFor={`${uid}-level`} className="text-xs font-medium text-muted-foreground">
                        Level
                    </Label>
                    <Select
                        value={filters.level || ANY_LEVEL}
                        onValueChange={(v) => set('level')(v === ANY_LEVEL ? '' : v)}
                    >
                        <SelectTrigger id={`${uid}-level`} className="h-11 w-full bg-card data-[size=default]:h-11">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="theme-light">
                            <SelectItem value={ANY_LEVEL}>Any level</SelectItem>
                            {levels.map((l) => (
                                <SelectItem key={l} value={l}>
                                    {l}
                                </SelectItem>
                            ))}
                            {filters.level && !levels.includes(filters.level) ? (
                                <SelectItem value={filters.level}>{filters.level}</SelectItem>
                            ) : null}
                        </SelectContent>
                    </Select>
                </div>

                <div className="grid gap-1.5 md:w-48">
                    <Label htmlFor={`${uid}-sort`} className="text-xs font-medium text-muted-foreground">
                        Sort by
                    </Label>
                    <Select value={filters.ordering} onValueChange={set('ordering')}>
                        <SelectTrigger id={`${uid}-sort`} className="h-11 w-full bg-card data-[size=default]:h-11">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="theme-light">
                            {SELLER_SORTS.map((s) => (
                                <SelectItem key={s.value} value={s.value}>
                                    {s.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {skills.length ? (
                <div className="space-y-2">
                    <p id={`${uid}-skills`} className="text-xs font-medium text-muted-foreground">
                        Skill
                    </p>
                    <ToggleGroup
                        type="single"
                        spacing={2}
                        value={filters.skill}
                        onValueChange={(v) => set('skill')(v || '')}
                        aria-labelledby={`${uid}-skills`}
                        className="flex w-full flex-wrap justify-start gap-2"
                    >
                        {skills.map((s) => (
                            <ToggleGroupItem
                                key={s}
                                value={s}
                                variant="outline"
                                className="h-11 flex-none cursor-pointer rounded-full border-border bg-card px-4 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                            >
                                {s}
                            </ToggleGroupItem>
                        ))}
                    </ToggleGroup>
                </div>
            ) : null}

            {isError ? (
                <Alert variant="destructive">
                    <AlertTitle>Sellers couldn&apos;t load</AlertTitle>
                    <AlertDescription>
                        <p>Check your connection and try again.</p>
                        <Button variant="outline" className="mt-3 h-11" onClick={() => refetch()} disabled={isFetching}>
                            Try again
                        </Button>
                    </AlertDescription>
                </Alert>
            ) : isPending ? (
                <GridSkeleton />
            ) : (
                <div aria-busy={isFetching}>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-muted-foreground" aria-live="polite">
                            <span className="font-mono font-medium text-foreground">{sellers.length}</span> seller
                            {sellers.length === 1 ? '' : 's'}
                            {filters.search ? (
                                <>
                                    {' '}
                                    for “<span className="text-foreground">{filters.search}</span>”
                                </>
                            ) : null}
                        </p>
                        {filtered ? (
                            <Button variant="ghost" className="h-11" onClick={clearAll}>
                                Clear filters
                            </Button>
                        ) : null}
                    </div>

                    {sellers.length ? (
                        <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                            {sellers.map((s, i) => (
                                <Reveal as="li" key={s.slug} delay={Math.min(i, 6) * 0.05}>
                                    <SellerCard seller={s} />
                                </Reveal>
                            ))}
                        </ul>
                    ) : (
                        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
                            <p className="mx-auto max-w-md text-lg font-semibold text-foreground">
                                {filtered ? 'No sellers match these filters' : 'No public sellers yet'}
                            </p>
                            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
                                {filtered
                                    ? 'Try another skill or level, or clear the search.'
                                    : 'Browse our fixed-price services in the meantime.'}
                            </p>
                            {filtered ? (
                                <Button variant="outline" className="mt-6 h-11" onClick={clearAll}>
                                    Clear filters
                                </Button>
                            ) : (
                                <Button asChild variant="outline" className="mt-6 h-11">
                                    <Link href="/services">Browse services</Link>
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
