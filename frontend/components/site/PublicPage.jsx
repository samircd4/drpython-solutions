import { cn } from '@/lib/utils';

/**
 * Root of every redesigned public page (public design system v1, docs/06-design.md "Public design system v1"):
 * light paper palette with the graph-paper grid in the side margins. Compose the page from
 * <Section tone="paper|muted|teal"> blocks inside it.
 */
export default function PublicPage({ className, children }) {
    return (
        <div className={cn('theme-light min-h-screen bg-background bg-grid text-foreground selection:bg-accent', className)}>
            {children}
        </div>
    );
}
