'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import {
    Carousel,
    CarouselContent,
    CarouselItem,
    CarouselNext,
    CarouselPrevious,
} from '@/components/ui/carousel';

/**
 * Image carousel with thumbnails, for services, case studies and blog galleries.
 * Moves only when the visitor asks (no autoplay). `images` are absolute URLs; `aspect` sets the
 * slide shape (Tailwind classes), e.g. wider for full-width case studies.
 */
export default function ImageGallery({ images = [], title, aspect = 'aspect-[16/10]' }) {
    const [api, setApi] = useState(null);
    const [current, setCurrent] = useState(0);

    useEffect(() => {
        if (!api) return undefined;
        const onSelect = () => setCurrent(api.selectedScrollSnap());
        onSelect();
        api.on('select', onSelect);
        api.on('reInit', onSelect);
        return () => {
            api.off('select', onSelect);
            api.off('reInit', onSelect);
        };
    }, [api]);

    if (!images.length) {
        return (
            <div className={cn('flex items-center justify-center rounded-2xl border border-border bg-muted font-mono text-sm text-muted-foreground', aspect)}>
                No preview images
            </div>
        );
    }

    const multiple = images.length > 1;

    return (
        <div className="space-y-3">
            <Carousel setApi={setApi} opts={{ loop: multiple }} className="overflow-hidden rounded-2xl border border-border bg-muted">
                <CarouselContent className="ml-0">
                    {images.map((src, i) => (
                        <CarouselItem key={src} className="pl-0">
                            <div className={cn('relative', aspect)}>
                                <Image
                                    src={src}
                                    alt={multiple ? `${title}, image ${i + 1} of ${images.length}` : title}
                                    fill
                                    unoptimized
                                    priority={i === 0}
                                    sizes="(max-width: 1024px) 100vw, 60vw"
                                    className="object-cover"
                                />
                            </div>
                        </CarouselItem>
                    ))}
                </CarouselContent>
                {multiple ? (
                    <>
                        <CarouselPrevious className="left-3 size-11 border-border bg-card/95" />
                        <CarouselNext className="right-3 size-11 border-border bg-card/95" />
                        <p className="absolute right-3 bottom-3 rounded-full bg-card/95 px-2.5 py-1 font-mono text-xs text-foreground" aria-live="polite">
                            {current + 1} / {images.length}
                        </p>
                    </>
                ) : null}
            </Carousel>

            {multiple ? (
                <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Choose an image">
                    {images.map((src, i) => (
                        <li key={src} className="shrink-0">
                            <button
                                type="button"
                                onClick={() => api?.scrollTo(i)}
                                aria-label={`Show image ${i + 1}`}
                                aria-current={current === i ? 'true' : undefined}
                                className={cn(
                                    'relative block aspect-[16/10] w-20 overflow-hidden rounded-lg border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-24',
                                    current === i ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100',
                                )}
                            >
                                <Image src={src} alt="" fill unoptimized sizes="96px" className="object-cover" />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
        </div>
    );
}
