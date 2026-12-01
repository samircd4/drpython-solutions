'use client';

import { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ratingSummary } from '@/lib/service-utils';

const PAGE = 4;

function Stars({ value, className }) {
    const full = Math.round(value ?? 0);
    return (
        <span className={cn('inline-flex', className)} role="img" aria-label={`${value ?? 0} out of 5`}>
            {[1, 2, 3, 4, 5].map((s) => (
                <Star
                    key={s}
                    className={cn('size-4', s <= full ? 'fill-current text-brand-ink' : 'text-border')}
                    aria-hidden="true"
                />
            ))}
        </span>
    );
}

function ReviewCard({ review }) {
    const avatar = review.avatar ? getFullAvatarUrl(review.avatar) : null;
    const image = review.image ? getFullAvatarUrl(review.image) : null;
    const meta = [review.budget && `Budget ${review.budget}`, review.duration && `Delivered in ${review.duration}`].filter(Boolean);

    return (
        <li className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start gap-4">
                <Avatar className="size-11">
                    {avatar ? <AvatarImage src={avatar} alt="" /> : null}
                    <AvatarFallback className="bg-accent text-sm font-semibold text-brand-ink">{review.initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <p className="font-semibold text-foreground">{review.name}</p>
                        {review.date ? <p className="font-mono text-xs text-muted-foreground">{review.date}</p> : null}
                    </div>
                    {review.rating ? <Stars value={review.rating} className="mt-1" /> : null}
                </div>
            </div>

            {review.text ? <p className="mt-4 max-w-prose leading-relaxed text-foreground">{review.text}</p> : null}

            {review.subRatings ? (
                <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {Object.entries(review.subRatings)
                        .filter(([, v]) => v)
                        .map(([k, v]) => (
                            <div key={k} className="flex gap-1.5">
                                <dt className="capitalize text-muted-foreground">{k}</dt>
                                <dd className="font-mono text-foreground">{v}/5</dd>
                            </div>
                        ))}
                </dl>
            ) : null}

            {meta.length ? <p className="mt-4 font-mono text-xs text-muted-foreground">{meta.join(' · ')}</p> : null}

            {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt={`Delivered work for ${review.name}`} className="mt-4 h-40 w-full max-w-sm rounded-xl border border-border object-cover" loading="lazy" />
            ) : null}
        </li>
    );
}

/** Real reviews only: summary, rating filter and "show more". Renders nothing when there are none. */
export default function ServiceReviews({ reviews }) {
    const [filter, setFilter] = useState('all');
    const [visible, setVisible] = useState(PAGE);
    const summary = useMemo(() => ratingSummary(reviews), [reviews]);

    const filtered = useMemo(
        () => (filter === 'all' ? reviews : reviews.filter((r) => Math.round(r.rating ?? 0) === Number(filter))),
        [reviews, filter],
    );
    const shown = filtered.slice(0, visible);

    return (
        <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
                <div className="rounded-2xl border border-border bg-card p-6 lg:sticky lg:top-28">
                    {summary.average != null ? (
                        <>
                            <p className="font-display text-5xl font-semibold tracking-tight">{summary.average.toFixed(1)}</p>
                            <Stars value={summary.average} className="mt-2" />
                            <p className="mt-1 text-sm text-muted-foreground">
                                {summary.count} rated review{summary.count === 1 ? '' : 's'}
                            </p>
                            <ul className="mt-6 space-y-2" aria-label="Rating breakdown">
                                {summary.distribution.map((d) => (
                                    <li key={d.star} className="flex items-center gap-3 text-sm">
                                        <span className="w-8 font-mono text-muted-foreground">{d.star}★</span>
                                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                            <span className="block h-full rounded-full bg-primary" style={{ width: `${d.percent}%` }} />
                                        </span>
                                        <span className="w-10 text-right font-mono text-muted-foreground">{d.count}</span>
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p className="text-muted-foreground">{reviews.length} written review{reviews.length === 1 ? '' : 's'}</p>
                    )}
                </div>
            </div>

            <div className="lg:col-span-8">
                <div className="mb-5 flex items-end justify-between gap-4">
                    <p className="text-sm text-muted-foreground" aria-live="polite">
                        Showing <span className="font-mono text-foreground">{shown.length}</span> of{' '}
                        <span className="font-mono text-foreground">{filtered.length}</span>
                    </p>
                    {summary.count > 1 ? (
                        <div className="grid gap-1.5">
                            <Label htmlFor="review-filter" className="text-xs text-muted-foreground">
                                Rating
                            </Label>
                            <Select
                                value={filter}
                                onValueChange={(v) => {
                                    setFilter(v);
                                    setVisible(PAGE);
                                }}
                            >
                                <SelectTrigger id="review-filter" className="h-11 w-40 bg-card">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="theme-light">
                                    <SelectItem value="all">All ratings</SelectItem>
                                    {[5, 4, 3, 2, 1].map((s) => (
                                        <SelectItem key={s} value={String(s)}>
                                            {s} star{s === 1 ? '' : 's'}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ) : null}
                </div>

                {shown.length ? (
                    <ul className="space-y-4">
                        {shown.map((r) => (
                            <ReviewCard key={r.id} review={r} />
                        ))}
                    </ul>
                ) : (
                    <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-muted-foreground">
                        No reviews with this rating.
                    </p>
                )}

                {visible < filtered.length ? (
                    <Button variant="outline" className="mt-6 h-11 bg-card" onClick={() => setVisible((v) => v + PAGE)}>
                        Show more ({filtered.length - visible})
                    </Button>
                ) : null}
            </div>
        </div>
    );
}
