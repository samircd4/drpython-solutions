'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import SellerAvatar from './SellerAvatar';
import { usePublicSellerReviews } from '@/hooks/usePublicSellers';
import { serviceHref } from '@/lib/service-utils';

const PAGE_SIZE = 10; // the API's page size

function Stars({ value }) {
    const rounded = Math.round(Number(value) || 0);
    return (
        <span className="inline-flex" role="img" aria-label={`${Number(value).toFixed(1)} out of 5`}>
            {[1, 2, 3, 4, 5].map((s) => (
                <Star
                    key={s}
                    className={cn('size-4', s <= rounded ? 'fill-current text-brand-ink' : 'text-border')}
                    aria-hidden="true"
                />
            ))}
        </span>
    );
}

const formatDate = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? ''
        : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
};

function ReviewItem({ review }) {
    const subRatings = [
        ['Communication', review.rating_communication],
        ['Quality', review.rating_quality],
        ['Timeliness', review.rating_timeliness],
    ].filter(([, v]) => v);

    return (
        <li className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start gap-4">
                <SellerAvatar name={review.reviewer_name} src={review.reviewer_avatar} className="size-11" />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <p className="font-semibold text-foreground">{review.reviewer_name}</p>
                        <time dateTime={review.created_at} className="font-mono text-xs text-muted-foreground">
                            {formatDate(review.created_at)}
                        </time>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Stars value={review.rating} />
                        {review.service_title ? (
                            <Link
                                href={serviceHref({ slug: review.service_slug })}
                                className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
                            >
                                {review.service_title}
                            </Link>
                        ) : null}
                    </div>
                </div>
            </div>
            {review.comment ? (
                <p className="mt-4 max-w-prose leading-relaxed whitespace-pre-line text-foreground">{review.comment}</p>
            ) : null}
            {subRatings.length ? (
                <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {subRatings.map(([k, v]) => (
                        <div key={k} className="flex gap-1.5">
                            <dt className="text-muted-foreground">{k}</dt>
                            <dd className="font-mono text-foreground">{v}/5</dd>
                        </div>
                    ))}
                </dl>
            ) : null}
        </li>
    );
}

/** Client reviews of the seller's projects, ten per page. Reviewers appear as "First L.". */
export default function SellerReviews({ slug, total }) {
    const [page, setPage] = useState(1);
    const { data, isPending, isError, isFetching, isPlaceholderData, refetch } = usePublicSellerReviews(slug, page, {
        enabled: total > 0,
    });

    if (isError) {
        return (
            <Alert variant="destructive">
                <AlertTitle>Reviews couldn&apos;t load</AlertTitle>
                <AlertDescription>
                    <Button variant="outline" className="mt-3 h-11" onClick={() => refetch()} disabled={isFetching}>
                        Try again
                    </Button>
                </AlertDescription>
            </Alert>
        );
    }
    if (isPending) {
        return (
            <div className="space-y-4" aria-hidden="true">
                {[0, 1].map((i) => (
                    <Skeleton key={i} className="h-36 w-full rounded-2xl" />
                ))}
            </div>
        );
    }

    const reviews = data?.results ?? [];
    const pages = Math.max(1, Math.ceil((data?.count ?? 0) / PAGE_SIZE));

    return (
        <div aria-busy={isFetching}>
            <ul className={cn('space-y-4', isPlaceholderData && 'opacity-60')}>
                {reviews.map((r) => (
                    <ReviewItem key={r.id} review={r} />
                ))}
            </ul>
            {pages > 1 ? (
                <nav className="mt-6 flex items-center justify-between gap-3" aria-label="Review pages">
                    <Button
                        variant="outline"
                        className="h-11 bg-card"
                        onClick={() => setPage((p) => p - 1)}
                        disabled={page <= 1 || isFetching}
                    >
                        Newer
                    </Button>
                    <p className="font-mono text-sm text-muted-foreground" aria-live="polite">
                        Page {page} of {pages}
                    </p>
                    <Button
                        variant="outline"
                        className="h-11 bg-card"
                        onClick={() => setPage((p) => p + 1)}
                        disabled={!data?.next || isFetching}
                    >
                        Older
                    </Button>
                </nav>
            ) : null}
        </div>
    );
}
