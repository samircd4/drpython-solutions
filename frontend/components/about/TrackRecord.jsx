'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { usePublicPortfolio } from '@/hooks/usePublicPortfolio';
import { HOME_REVIEW_FILTERS, averageRating, usePublicReviews } from '@/hooks/usePublicReviews';

/**
 * Live numbers only: published case studies and client reviews from the API.
 * Each figure hides when it has no data; the block renders nothing when both are empty.
 * A block, not a Section, so hiding it never puts two same-tone bands next to each other.
 */
export default function TrackRecord({ className }) {
    const portfolio = usePublicPortfolio();
    const reviews = usePublicReviews(HOME_REVIEW_FILTERS);

    const loading = portfolio.isPending || reviews.isPending;
    const projectCount = portfolio.data?.length ?? 0;
    const reviewList = reviews.data ?? [];
    const avg = averageRating(reviewList);
    const reviewCount = reviewList.length >= HOME_REVIEW_FILTERS.limit ? `${HOME_REVIEW_FILTERS.limit}+` : reviewList.length;

    const items = [
        projectCount > 0 && {
            value: String(projectCount),
            label: `published case ${projectCount === 1 ? 'study' : 'studies'}`,
            href: '/portfolio',
            link: 'Read them',
        },
        avg && {
            value: `${avg.toFixed(1)} / 5`,
            label: `average from ${reviewCount} client ${reviewCount === 1 ? 'review' : 'reviews'}`,
            href: '/#reviews',
            link: 'See reviews',
        },
    ].filter(Boolean);

    if (loading) {
        return (
            <div className={className} aria-hidden="true">
                <Skeleton className="h-5 w-40" />
                <div className="mt-4 grid gap-6 sm:grid-cols-2">
                    <Skeleton className="h-36 rounded-2xl" />
                    <Skeleton className="h-36 rounded-2xl" />
                </div>
            </div>
        );
    }
    if (!items.length) return null;

    return (
        <div className={className}>
            <h3 className="text-sm font-medium text-brand-ink">Counted live from this site</h3>
            <ul className="mt-4 grid gap-6 sm:grid-cols-2">
                {items.map((it) => (
                    <li key={it.href} className="rounded-2xl border border-border bg-card p-6">
                        <p className="font-display text-4xl font-semibold tracking-tight text-foreground md:text-5xl">{it.value}</p>
                        <p className="mt-2 text-muted-foreground">{it.label}</p>
                        <Link
                            href={it.href}
                            className="mt-4 inline-flex min-h-11 items-center gap-1 rounded-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            {it.link}
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
