import { cn } from '@/lib/utils';

/** Editorial section heading: small label + title + optional lede. Left-aligned by design. */
export default function SectionHeading({ index, label, title, children, className }) {
    return (
        <div className={cn('max-w-2xl', className)}>
            <p className="flex items-center gap-3 text-sm font-medium text-brand-ink">
                {index ? <span className="font-mono">{index}</span> : null}
                {index ? <span aria-hidden="true" className="h-px w-8 bg-current opacity-40" /> : null}
                {label}
            </p>
            <h2 className="mt-4 font-display text-3xl font-semibold leading-[1.15] tracking-tight text-foreground text-balance md:text-5xl">
                {title}
            </h2>
            {children ? (
                <p className="mt-5 max-w-prose text-base leading-relaxed text-muted-foreground md:text-lg">
                    {children}
                </p>
            ) : null}
        </div>
    );
}
