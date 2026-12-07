'use client';

import { Star } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

const SCORES = [1, 2, 3, 4, 5];

/** 1–5 as a row of star radios: arrow keys move, the stars up to the choice are filled. */
export default function StarRating({ value, onChange, label, disabled = false }) {
    return (
        <RadioGroup
            value={value ? String(value) : ''}
            onValueChange={(v) => onChange(Number(v))}
            className="flex gap-1"
            aria-label={label}
            disabled={disabled}
        >
            {SCORES.map((n) => (
                <label key={n} className="cursor-pointer rounded-sm p-0.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                    <RadioGroupItem value={String(n)} className="sr-only" aria-label={`${n} of 5`} />
                    <Star className={cn('size-5 transition-colors', value >= n ? 'fill-primary text-primary' : 'text-muted-foreground')} aria-hidden />
                </label>
            ))}
        </RadioGroup>
    );
}

/** Read-only stars for a submitted score. */
export function Stars({ value, className }) {
    return (
        <span className={cn('inline-flex gap-0.5', className)} aria-label={`${value} of 5`} role="img">
            {SCORES.map((n) => (
                <Star key={n} className={cn('size-3.5', value >= n ? 'fill-primary text-primary' : 'text-muted-foreground/40')} aria-hidden />
            ))}
        </span>
    );
}
