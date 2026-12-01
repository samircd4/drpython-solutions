import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import Wordmark from '@/components/site/Wordmark';

/**
 * Layout for /admin/login and /admin/register (no site navbar on /admin routes).
 * Light paper with the side-margin grid; a deep-teal brand panel on large screens.
 */
export default function AuthShell({ title, description, children, footer, wide = false }) {
    return (
        <div className="theme-light min-h-screen bg-background bg-grid text-foreground">
            <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-12">
                <aside className="theme-teal relative hidden flex-col justify-between bg-background p-12 text-foreground lg:col-span-5 lg:flex">
                    <Link href="/" className="w-fit rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <Wordmark />
                        <span className="sr-only">Dr Python Solutions home</span>
                    </Link>
                    <div>
                        <p className="font-display text-4xl font-semibold leading-[1.1] tracking-tight text-balance">
                            Your projects, files, messages and invoices in one place.
                        </p>
                        <p className="mt-5 max-w-sm text-lg leading-relaxed text-muted-foreground">
                            Sign in to follow a project, pay an invoice or message the engineer working on it.
                        </p>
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
                        <Link
                            href="/"
                            className="mb-10 inline-flex rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
                        >
                            <Wordmark />
                            <span className="sr-only">Dr Python Solutions home</span>
                        </Link>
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
