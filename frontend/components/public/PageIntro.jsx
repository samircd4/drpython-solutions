import { cn } from '@/lib/utils';
import Section from '@/components/site/Section';

/**
 * First block of an inner public page (paper): small label, big h1, lede on the right.
 * Clears the fixed navbar. `children` (optional) renders under the heading row.
 */
export default function PageIntro({ label, title, lede, children, className }) {
    return (
        <Section containerClassName={cn('pt-32 pb-12 md:pt-40 md:pb-16', className)}>
            <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-8">
                    {label ? <p className="text-sm font-medium text-brand-ink">{label}</p> : null}
                    <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.05] tracking-tight text-balance md:text-7xl">
                        {title}
                    </h1>
                </div>
                {lede ? (
                    <p className="max-w-prose text-lg leading-relaxed text-muted-foreground lg:col-span-4">{lede}</p>
                ) : null}
            </div>
            {children}
        </Section>
    );
}
