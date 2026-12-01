'use client';

import Link from 'next/link';
import { Star } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { HOME_REVIEW_FILTERS, averageRating, usePublicReviews } from '@/hooks/usePublicReviews';

/**
 * Real rating + review count from /public/reviews/, shown under the hero CTAs.
 * Renders nothing if there are no rated reviews (never a made-up number).
 */
export default function HeroProof() {
    const { data = [], isPending, isError } = usePublicReviews(HOME_REVIEW_FILTERS);

    if (isPending) return <Skeleton className="mt-8 h-11 w-72" aria-hidden="true" />;
    if (isError) return null;

    const avg = averageRating(data);
    if (!avg) return null;

    const count = data.length >= HOME_REVIEW_FILTERS.limit ? `${HOME_REVIEW_FILTERS.limit}+` : data.length;
    const faces = data.slice(0, 3);

    return (
        <Link
            href="#reviews"
            className="group mt-8 inline-flex min-h-11 items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            <span className="flex -space-x-2" aria-hidden="true">
                {faces.map((r) => {
                    const name = r.client_name || r.name || 'Client';
                    return (
                        <Avatar key={r.id} className="size-9 border-2 border-background">
                            {r.client_avatar || r.avatar ? <AvatarImage src={r.client_avatar || r.avatar} alt="" /> : null}
                            <AvatarFallback className="bg-accent text-xs font-semibold text-brand-ink">
                                {name.slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                    );
                })}
            </span>
            <span className="text-sm leading-tight">
                <span className="flex items-center gap-1 font-semibold text-foreground">
                    <Star className="size-4 fill-admin-warning text-admin-warning" aria-hidden="true" />
                    {avg.toFixed(1)} / 5
                </span>
                <span className="text-muted-foreground group-hover:text-foreground group-hover:underline">
                    from {count} client {count === 1 ? 'review' : 'reviews'}
                </span>
            </span>
        </Link>
    );
}
