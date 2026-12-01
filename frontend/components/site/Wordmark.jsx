import { cn } from '@/lib/utils';

const SUB = 'SOLUTIONS';

/**
 * Two-line wordmark: "Dr Python" on top, "SOLUTIONS" letter-spread underneath to
 * exactly the top line's width. The top line sets the width (inline-flex column);
 * the letters of the bottom line are spread with justify-between, so they always
 * line up at both edges at any font size.
 */
export default function Wordmark({ className }) {
    return (
        <span className={cn('inline-flex flex-col leading-none', className)}>
            <span className="font-display text-xl font-bold tracking-tight text-foreground">Dr Python</span>
            <span className="sr-only"> Solutions</span>
            <span aria-hidden="true" className="mt-1 flex w-full justify-between text-[0.6875rem] font-semibold text-muted-foreground">
                {SUB.split('').map((ch, i) => (
                    <span key={i}>{ch}</span>
                ))}
            </span>
        </span>
    );
}
