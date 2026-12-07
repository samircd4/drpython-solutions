// Server component.
import Image from 'next/image';
import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';
import Wordmark from '@/components/site/Wordmark';

const columns = [
    {
        title: 'Services',
        links: [
            { name: 'Web scraping', href: '/services' },
            { name: 'Price monitoring', href: '/services' },
            { name: 'Online stores', href: '/services' },
            { name: 'APIs & backends', href: '/services' },
            { name: 'Automation', href: '/services' },
        ],
    },
    {
        title: 'Company',
        links: [
            { name: 'Portfolio', href: '/portfolio' },
            { name: 'Sellers', href: '/sellers' },
            { name: 'How we work', href: '/our-process' },
            { name: 'Pricing', href: '/pricing' },
            { name: 'Journal', href: '/blog' },
            { name: 'About', href: '/about' },
        ],
    },
];

const linkClass =
    'inline-flex min-h-11 items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8';

export default function Footer() {
    return (
        <footer className="theme-teal bg-background bg-grid text-foreground">
            <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
                <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-12">
                    <div className="lg:col-span-4">
                        <Link href="/" prefetch={false} className="inline-flex min-h-11 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <span className="relative size-9">
                                <Image src="/images/logo/logo.png" alt="" fill sizes="36px" className="object-contain" />
                            </span>
                            <Wordmark />
                        </Link>
                        <p className="mt-5 max-w-sm leading-relaxed text-muted-foreground">
                            Python scrapers, automations, APIs and online stores, built to a fixed scope and handed over with the code.
                        </p>
                        <Link
                            href="/start-project"
                            prefetch={false}
                            className="mt-6 inline-flex min-h-11 items-center font-semibold text-brand-ink underline-offset-4 hover:underline"
                        >
                            Start a project →
                        </Link>
                    </div>

                    {columns.map((col) => (
                        <nav key={col.title} aria-label={col.title} className="lg:col-span-2">
                            <h2 className="text-sm font-semibold text-foreground">{col.title}</h2>
                            <ul className="mt-2 md:mt-4 md:space-y-1">
                                {col.links.map((l) => (
                                    <li key={l.name}>
                                        <Link href={l.href} prefetch={false} className={linkClass}>
                                            {l.name}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    ))}

                    <div className="lg:col-span-4">
                        <h2 className="text-sm font-semibold text-foreground">Contact</h2>
                        <ul className="mt-2 md:mt-4 md:space-y-1">
                            <li className="flex items-center gap-3">
                                <Mail className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                                <a href="mailto:contact@drpythonsolutions.com" className={`${linkClass} break-all`}>
                                    contact@drpythonsolutions.com
                                </a>
                            </li>
                            <li className="flex items-center gap-3">
                                <Phone className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                                <a href="tel:+8801781355377" className={linkClass}>
                                    +880 1781 355377
                                </a>
                            </li>
                            <li className="flex items-center gap-3">
                                <MapPin className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                                <span className="text-muted-foreground">Kishoreganj, Dhaka, Bangladesh</span>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="mt-14 flex flex-col gap-2 border-t border-border pt-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                    <p>© {new Date().getFullYear()} Dr Python Solutions. All rights reserved.</p>
                    <p className="flex flex-wrap items-center gap-x-4">
                        <Link href="/sitemap" prefetch={false} className={linkClass}>
                            Sitemap
                        </Link>
                        <span>Built with Python and Next.js.</span>
                    </p>
                </div>
            </div>
        </footer>
    );
}
