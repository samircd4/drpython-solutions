import { cn } from '@/lib/utils';

/**
 * Public design system v1 (locked, see docs/06-design.md "Public design system v1"): the only three section surfaces.
 * - paper: inherits the page (PublicPage) paper + side-margin grid.
 * - muted: light grey band.
 * - teal:  deep teal band (.theme-teal), light text, paper buttons.
 * Never put two bands of the same tone next to each other.
 */
const tones = {
    paper: '',
    muted: 'border-y border-border bg-muted bg-grid [--grid-fill:var(--muted)]',
    teal: 'theme-teal bg-background bg-grid text-foreground',
};

export default function Section({ tone = 'paper', className, containerClassName, children, ...props }) {
    return (
        <section className={cn(tones[tone], className)} {...props}>
            <div className={cn('mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8', containerClassName)}>{children}</div>
        </section>
    );
}
