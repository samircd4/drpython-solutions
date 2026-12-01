import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HeroProof from './HeroProof';

// A sample of what a scheduled scraping job prints. Shown as a concrete artefact
// of the work instead of an abstract illustration.
const runLog = [
    { label: 'fetched', value: '12,480 pages', note: 'proxies 8/8 ok' },
    { label: 'parsed', value: '11,902 products', note: '578 skipped: no price' },
    { label: 'changed', value: '341 prices', note: 'pushed to Shopify' },
    { label: 'report', value: 'price_changes.xlsx', note: 'emailed to ops@' },
    { label: 'done', value: '6m 12s', note: 'next run 06:00' },
];

const facts = [
    { k: 'Scraping', v: 'from $199' },
    { k: 'Online stores', v: 'from $599' },
    { k: 'Delivery', v: '3 days – 4 weeks' },
];

const stack = ['Python', 'Django', 'FastAPI', 'Scrapy', 'Playwright', 'PostgreSQL', 'Next.js', 'Shopify', 'Stripe', 'Docker'];

export default function HomeHero() {
    return (
        <section className="relative overflow-hidden">
            <div className="mx-auto grid max-w-7xl grid-cols-1 gap-14 px-4 pt-32 pb-16 sm:px-6 md:pt-40 md:pb-24 lg:grid-cols-12 lg:gap-10 lg:px-8">
                <div className="lg:col-span-7">
                    <p className="font-mono text-sm text-muted-foreground">
                        DrPython Solutions <span className="text-brand-ink">/</span> Python engineering studio
                    </p>

                    <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.06] tracking-tight text-foreground text-balance md:text-7xl">
                        Python that does the{' '}
                        <span className="underline decoration-brand-ink decoration-[5px] underline-offset-10 md:decoration-[7px] md:underline-offset-14">
                            boring work
                        </span>{' '}
                        for you.
                    </h1>

                    <p className="mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground md:text-xl">
                        We build scrapers, automations, APIs and online stores for teams that have outgrown
                        spreadsheets and copy-paste. Fixed scope, a demo every week, and the code is yours at the end.
                    </p>

                    <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                        <Button asChild size="lg" className="h-12 px-6 text-base">
                            <Link href="/start-project">
                                Start a project
                                <ArrowRight aria-hidden="true" />
                            </Link>
                        </Button>
                        <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
                            <Link href="/portfolio">See our work</Link>
                        </Button>
                    </div>

                    <HeroProof />

                    <dl className="mt-10 grid max-w-xl grid-cols-1 gap-4 border-t border-border pt-6 sm:grid-cols-3">
                        {facts.map((f) => (
                            <div key={f.k} className="flex items-baseline justify-between gap-4 sm:block">
                                <dt className="text-sm text-muted-foreground">{f.k}</dt>
                                <dd className="text-base font-semibold text-foreground sm:mt-1">{f.v}</dd>
                            </div>
                        ))}
                    </dl>
                </div>

                <div className="lg:col-span-5 lg:pt-8">
                    {/* Teal terminal card on the light page: the one high-contrast object in the hero. */}
                    <div className="theme-teal overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl shadow-black/20">
                        <div className="flex items-center justify-between border-b border-border px-4 py-3">
                            <div className="flex items-center gap-1.5" aria-hidden="true">
                                <span className="size-2.5 rounded-full bg-foreground/25" />
                                <span className="size-2.5 rounded-full bg-foreground/25" />
                                <span className="size-2.5 rounded-full bg-foreground/25" />
                            </div>
                            <span className="font-mono text-sm text-muted-foreground">nightly run · example</span>
                        </div>
                        <div className="overflow-x-auto p-5 font-mono text-sm leading-7">
                            <p>
                                <span className="text-brand-ink">$ </span>uv run jobs/price_watch.py --since 24h
                            </p>
                            {runLog.map((line) => (
                                <div
                                    key={line.label}
                                    className="grid grid-cols-[4.5rem_1fr] gap-x-3 whitespace-nowrap sm:grid-cols-[4.5rem_10rem_1fr] lg:grid-cols-[4.5rem_1fr] xl:grid-cols-[4.5rem_10rem_1fr]"
                                >
                                    <span className="text-muted-foreground">{line.label}</span>
                                    <span>{line.value}</span>
                                    {/* Third column only where the card is wide enough; otherwise the note sits under the value. */}
                                    <span className="col-start-2 text-muted-foreground sm:col-start-auto lg:col-start-2 xl:col-start-auto">
                                        {line.note}
                                    </span>
                                </div>
                            ))}
                            <p className="mt-2 text-brand-ink">✓ passed</p>
                        </div>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground">
                        What a price-monitoring job looks like once it runs on its own.
                    </p>
                </div>
            </div>

            <div className="border-y border-border bg-card">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-5 sm:px-6 lg:px-8">
                    <span className="text-sm font-medium text-foreground">Built with</span>
                    <ul className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-sm text-muted-foreground">
                        {stack.map((s) => (
                            <li key={s}>{s}</li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
}
