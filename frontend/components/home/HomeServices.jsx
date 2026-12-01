import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import SectionHeading from '@/components/site/SectionHeading';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';

const services = [
    {
        name: 'Web scraping & data pipelines',
        what: 'Collect prices, listings, leads or reviews on a schedule, cleaned and delivered to a sheet, database or API.',
        stack: 'Scrapy · Playwright · Postgres',
        price: 'from $199',
    },
    {
        name: 'Price monitoring',
        what: 'Track competitor prices every day and get alerts or automatic repricing when something moves.',
        stack: 'Python · scheduled jobs · Shopify API',
        price: 'from $249',
    },
    {
        name: 'Shopify & online stores',
        what: 'A ready-made store live in days, or a custom build with your catalogue, payments and stock sync.',
        stack: 'Shopify · Next.js · Stripe',
        price: 'from $599',
    },
    {
        name: 'APIs & backends',
        what: 'Django and FastAPI services that connect your tools, hold your data and stay up under load.',
        stack: 'Django · FastAPI · Docker',
    },
    {
        name: 'Automation & internal tools',
        what: 'Replace manual exports, copy-paste and report building with jobs and small dashboards your team can use.',
        stack: 'Python · Next.js · LLM APIs',
    },
];

export default function HomeServices() {
    return (
        <Section id="services" tone="teal">
            <div className="grid gap-12 lg:grid-cols-12">
                <div className="lg:col-span-4">
                    <div className="lg:sticky lg:top-28">
                        <SectionHeading index="02" label="Services" title="What we build">
                            Five kinds of work, all in Python. Prices are starting points; you get a fixed quote after a scope call.
                        </SectionHeading>
                        <Link
                            href="/services"
                            className="mt-4 inline-flex min-h-11 items-center gap-1 rounded-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            All services and packages
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                        </Link>
                    </div>
                </div>

                <ol className="lg:col-span-8">
                    {services.map((s, i) => (
                        <Reveal as="li" key={s.name} delay={i * 0.05} className="border-t border-border last:border-b">
                            <Link
                                href="/services"
                                className="group -mx-4 grid gap-x-6 gap-y-2 rounded-lg px-4 py-7 transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[3rem_1fr_auto]"
                            >
                                <span className="font-mono text-sm text-brand-ink">{String(i + 1).padStart(2, '0')}</span>
                                <div>
                                    <h3 className="text-xl font-semibold tracking-tight text-foreground">{s.name}</h3>
                                    <p className="mt-2 max-w-prose leading-relaxed text-muted-foreground">{s.what}</p>
                                    <p className="mt-3 font-mono text-sm text-muted-foreground">{s.stack}</p>
                                </div>
                                <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:justify-between">
                                    <span
                                        className={
                                            s.price
                                                ? 'rounded-full bg-accent px-3 py-1 text-sm font-semibold text-brand-ink'
                                                : 'rounded-full bg-muted px-3 py-1 text-sm font-medium text-muted-foreground'
                                        }
                                    >
                                        {s.price ?? 'Quoted'}
                                    </span>
                                    <ArrowUpRight
                                        aria-hidden="true"
                                        className="size-5 text-muted-foreground transition-colors group-hover:text-brand-ink"
                                    />
                                </div>
                            </Link>
                        </Reveal>
                    ))}
                </ol>
            </div>
        </Section>
    );
}
