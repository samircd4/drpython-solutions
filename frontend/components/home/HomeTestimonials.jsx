'use client';

import { Quote, Star } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import {
    Carousel,
    CarouselContent,
    CarouselItem,
    CarouselNext,
    CarouselPrevious,
} from '@/components/ui/carousel';
import { Skeleton } from '@/components/ui/skeleton';
import { HOME_REVIEW_FILTERS, usePublicReviews } from '@/hooks/usePublicReviews';
import SectionHeading from '@/components/site/SectionHeading';
import Section from '@/components/site/Section';


function initials(name) {
    return (
        name
            .split(' ')
            .filter(Boolean)
            .map((n) => n[0])
            .join('')
            .slice(0, 2)
            .toUpperCase() || 'CL'
    );
}

function Rating({ value }) {
    const rounded = Math.round(Number(value) || 0);
    if (!rounded) return null;
    return (
        <div className="flex gap-0.5" role="img" aria-label={`Rated ${rounded} out of 5`}>
            {[1, 2, 3, 4, 5].map((s) => (
                <Star
                    key={s}
                    aria-hidden="true"
                    className={s <= rounded ? 'size-4 fill-admin-warning text-admin-warning' : 'size-4 text-border'}
                />
            ))}
        </div>
    );
}

function ReviewCard({ review }) {
    const name = review.client_name || review.name || 'Client';
    const text = review.comment || review.text || '';
    const avatar = review.client_avatar || review.avatar;

    return (
        <Card className="h-full justify-between rounded-2xl shadow-sm">
            <CardContent className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <Rating value={review.rating} />
                    <Quote className="size-5 text-brand-ink/30" aria-hidden="true" />
                </div>
                <blockquote className="text-lg leading-relaxed text-foreground">{text}</blockquote>
            </CardContent>
            <CardFooter className="gap-3 border-t border-border pt-5">
                <Avatar className="size-10">
                    {avatar ? <AvatarImage src={avatar} alt="" /> : null}
                    <AvatarFallback className="bg-accent text-sm font-semibold text-brand-ink">{initials(name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{name}</p>
                    {review.service_title ? (
                        <p className="truncate text-sm text-muted-foreground">{review.service_title}</p>
                    ) : null}
                </div>
            </CardFooter>
        </Card>
    );
}

/**
 * Shows real client reviews from /public/reviews/. If there are none (or the
 * request fails) the section is not rendered: no placeholder testimonials.
 */
export default function HomeTestimonials() {
    const { data = [], isPending, isError } = usePublicReviews(HOME_REVIEW_FILTERS);
    const reviews = data.filter((r) => (r.comment || r.text || '').trim()).slice(0, 12);

    if (isError || (!isPending && reviews.length === 0)) return null;

    return (
        <Section id="reviews" tone="muted">
            {isPending ? (
                <div aria-busy="true" aria-label="Loading reviews">
                    <Skeleton className="h-10 w-72" />
                    <div className="mt-12 grid gap-6 md:grid-cols-3">
                        <Skeleton className="h-56 rounded-2xl" />
                        <Skeleton className="hidden h-56 rounded-2xl md:block" />
                        <Skeleton className="hidden h-56 rounded-2xl md:block" />
                    </div>
                </div>
            ) : (
                <Carousel opts={{ align: 'start' }}>
                    <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
                        <SectionHeading label="Reviews" title="What clients said after launch" />
                        {reviews.length > 1 ? (
                            <div className="flex gap-2">
                                {/* Override the generated absolute positioning so the arrows sit in the header. */}
                                <CarouselPrevious className="static size-11 translate-y-0 bg-card" />
                                <CarouselNext className="static size-11 translate-y-0 bg-card" />
                            </div>
                        ) : null}
                    </div>
                    <CarouselContent>
                        {reviews.map((r) => (
                            <CarouselItem key={r.id} className="md:basis-1/2 lg:basis-1/3">
                                <ReviewCard review={r} />
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
            )}
        </Section>
    );
}
