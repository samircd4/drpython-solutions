import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, FileText, MessagesSquare, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import Wordmark from '@/components/site/Wordmark';

const POINTS = [
    { icon: FileText, text: 'Milestones, files and invoices for every project' },
    { icon: MessagesSquare, text: 'Message the engineer working on your project' },
    { icon: ShieldCheck, text: 'Fixed prices agreed before any work starts' },
];

/** The real logo next to the wordmark, linking home. */
function Brand({ className }) {
    return (
        <Link
            href="/"
            className={cn(
                'inline-flex w-fit items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                className,
            )}
        >
            <span className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <Image src="/images/logo/logo.png" alt="" fill sizes="44px" className="object-contain p-1" priority />
            </span>
            <Wordmark />
            <span className="sr-only">Dr Python Solutions home</span>
        </Link>
    );
}

/**
 * Layout for /login, /admin/login and /admin/register (no site navbar on these routes).
 * Light paper with the side-margin grid; a deep-teal brand panel on large screens.
 */
export default function AuthShell({ title, description, children, footer, wide = false }) {
    return (
        <div className="theme-light min-h-screen bg-background bg-grid text-foreground">
            <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-12">
                <aside className="theme-teal relative hidden flex-col justify-between overflow-hidden bg-background p-12 text-foreground lg:col-span-5 lg:flex">
                    <Brand />
                    <div>
                        <p className="font-display text-4xl font-semibold leading-[1.1] tracking-tight text-balance">
                            Python engineering you can follow, line by line.
                        </p>
                        <p className="mt-5 max-w-sm text-lg leading-relaxed text-muted-foreground">
                            Scrapers, APIs, automations and data pipelines, built by senior engineers and delivered in clear milestones.
                        </p>
                        <ul className="mt-8 space-y-4">
                            {POINTS.map(({ icon: Icon, text }) => (
                                <li key={text} className="flex items-start gap-3">
                                    <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card/40">
                                        <Icon className="size-4 text-brand-ink" aria-hidden="true" />
                                    </span>
                                    <span className="pt-1 text-sm leading-relaxed text-foreground/90">{text}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <Link
                        href="/"
                        className="inline-flex min-h-11 w-fit items-center gap-2 rounded-sm text-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <ArrowLeft className="size-4" aria-hidden="true" />
                        Back to the website
                    </Link>
                </aside>

                <div className="flex flex-col justify-center px-4 py-12 sm:px-8 lg:col-span-7 lg:px-16">
                    <div className={cn('mx-auto w-full', wide ? 'max-w-xl' : 'max-w-md')}>
                        <Brand className="mb-10 lg:hidden" />
                        <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
                        {description ? <p className="mt-2 text-muted-foreground">{description}</p> : null}
                        <div className="mt-8">{children}</div>
                        {footer ? <div className="mt-8 text-sm text-muted-foreground">{footer}</div> : null}
                        <Link
                            href="/"
                            className="mt-10 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
                        >
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            Back to the website
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
