'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Clock, Heart, Share2, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFullMediaUrl } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { formatPrice, serviceHref, serviceImages, startingPrice } from '@/lib/service-utils';

/**
 * Marketplace card: static cover, title, seller, delivery, real rating, starting price.
 * Save and share sit outside the link so they're separate tab stops.
 */
export default function ServiceCard({ service, saved, onToggleSave, onShare, priority = false }) {
    const href = serviceHref(service);
    const cover = serviceImages(service, getFullMediaUrl)[0];
    const reviewCount = Number(service.reviews_count ?? 0);
    const rating = Number(service.rating);
    const hasRating = reviewCount > 0 && rating > 0;
    const sellerName = service.seller?.name || 'Dr Python';
    const price = startingPrice(service);

    return (
        <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/40 focus-within:border-primary/40">
            <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-muted">
                {cover ? (
                    <Image
                        src={cover}
                        alt=""
                        fill
                        unoptimized
                        priority={priority}
                        sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                        className="object-cover"
                    />
                ) : (
                    <div className="flex h-full items-center justify-center font-mono text-sm text-muted-foreground">
                        No preview
                    </div>
                )}
            </div>

            <div className="flex flex-1 flex-col p-5">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                    {service.category ? <Badge variant="secondary">{service.category}</Badge> : null}
                    {service.isNew ? <Badge variant="outline">New</Badge> : null}
                </div>

                <h3 className="text-lg font-semibold leading-snug tracking-tight text-foreground">
                    {/* The stretched link makes the whole card clickable while keeping one link per card. */}
                    <Link
                        href={href}
                        className="line-clamp-2 rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                    >
                        {service.title}
                    </Link>
                </h3>

                <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <Avatar className="size-6">
                        <AvatarFallback className="bg-accent text-xs font-semibold text-brand-ink">
                            {sellerName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    <span className="truncate">{sellerName}</span>
                </div>

                <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                    <div className="space-y-1 text-sm">
                        {hasRating ? (
                            <p className="flex items-center gap-1 text-foreground">
                                <Star className="size-4 fill-current text-brand-ink" aria-hidden="true" />
                                <span className="font-semibold">{rating.toFixed(1)}</span>
                                <span className="text-muted-foreground">
                                    ({reviewCount} review{reviewCount === 1 ? '' : 's'})
                                </span>
                            </p>
                        ) : (
                            <p className="text-muted-foreground">No reviews yet</p>
                        )}
                        {service.delivery ? (
                            <p className="flex items-center gap-1 font-mono text-muted-foreground">
                                <Clock className="size-3.5" aria-hidden="true" />
                                {service.delivery}
                            </p>
                        ) : null}
                    </div>
                    {price > 0 ? (
                        <p className="text-right">
                            <span className="block text-xs text-muted-foreground">From</span>
                            <span className="font-mono text-xl font-semibold text-foreground">{formatPrice(price)}</span>
                        </p>
                    ) : (
                        <span className="text-sm font-medium text-muted-foreground">Quoted</span>
                    )}
                </div>
            </div>

            {/* Above the stretched link (z-10) so they stay clickable. */}
            <div className="absolute top-3 right-3 z-10 flex gap-2">
                <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="size-11 rounded-full border border-border bg-card/95 shadow-sm"
                    onClick={() => onShare?.(service)}
                    aria-label={`Share ${service.title}`}
                >
                    <Share2 className="size-4" aria-hidden="true" />
                </Button>
                <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="size-11 rounded-full border border-border bg-card/95 shadow-sm"
                    onClick={() => onToggleSave?.(service.id)}
                    aria-pressed={Boolean(saved)}
                    aria-label={saved ? `Remove ${service.title} from saved` : `Save ${service.title}`}
                >
                    <Heart className={cn('size-4', saved && 'fill-current text-brand-ink')} aria-hidden="true" />
                </Button>
            </div>
        </article>
    );
}
