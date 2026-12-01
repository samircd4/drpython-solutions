import Link from 'next/link';
import { ArrowUpRight, ShoppingBag, Database, Workflow } from 'lucide-react';
import SectionHeading from '@/components/site/SectionHeading';
import Reveal from '@/components/site/Reveal';

const audiences = [
    {
        icon: ShoppingBag,
        who: 'Online store owners',
        problem: 'You check competitor prices by hand, or update stock in three places every morning.',
        build: 'Price monitoring, stock and catalogue sync, and Shopify stores that update themselves.',
    },
    {
        icon: Database,
        who: 'Agencies and data teams',
        problem: 'You need data from sites that have no API, every day, clean and in the same shape.',
        build: 'Scraping pipelines that deliver straight into your database, sheet or API.',
    },
    {
        icon: Workflow,
        who: 'Operations and back office',
        problem: 'Someone spends hours a week exporting, copying and rebuilding the same report.',
        build: 'Scheduled jobs and small internal dashboards that do it for them.',
    },
];

export default function HomeAudience() {
    return (
        <section id="who" className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 md:pt-28 lg:px-8">
            <SectionHeading index="01" label="Who it's for" title="Sound familiar?">
                Most projects start with one of these three situations.
            </SectionHeading>

            <ul className="mt-12 grid gap-6 md:grid-cols-3">
                {audiences.map((a, i) => (
                    <Reveal as="li" key={a.who} delay={i * 0.05} className="flex">
                        <div className="flex w-full flex-col rounded-2xl border border-border bg-card p-7 shadow-sm">
                            <span className="grid size-11 place-items-center rounded-xl bg-accent text-brand-ink">
                                <a.icon className="size-5" aria-hidden="true" />
                            </span>
                            <h3 className="mt-6 text-lg font-semibold text-foreground">{a.who}</h3>
                            <p className="mt-3 font-display text-xl leading-snug text-foreground">&ldquo;{a.problem}&rdquo;</p>
                            <div className="mt-6 border-t border-border pt-5">
                                <p className="text-sm font-semibold text-brand-ink">What we build</p>
                                <p className="mt-1 leading-relaxed text-muted-foreground">{a.build}</p>
                            </div>
                        </div>
                    </Reveal>
                ))}
            </ul>

            <Link
                href="/start-project"
                className="mt-8 inline-flex min-h-11 items-center gap-1 rounded-sm font-semibold text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                Something else? Tell us about it
                <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
        </section>
    );
}
