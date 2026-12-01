import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import ServiceCatalog from '@/components/marketplace/ServiceCatalog';

// Public design system v1 (locked, docs/06-design.md). Rhythm: paper (intro), muted (catalogue), paper (custom work),
// then the teal footer.
export default function ServicesView() {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 pb-12 md:pt-40 md:pb-16">
                <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-8">
                        <p className="text-sm font-medium text-brand-ink">Services</p>
                        <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.05] tracking-tight text-balance md:text-7xl">
                            Fixed-price packages for Python work
                        </h1>
                    </div>
                    <p className="max-w-prose text-lg leading-relaxed text-muted-foreground lg:col-span-4">
                        Each service comes in up to three packages with a set price, delivery time and number of revisions.
                        Pay through Stripe and follow the work in your dashboard.
                    </p>
                </div>
            </Section>

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <h2 className="sr-only">Browse services</h2>
                <ServiceCatalog />
            </Section>

            <Section>
                <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-7">
                        <h2 className="font-display text-3xl font-semibold leading-[1.15] tracking-tight text-balance md:text-5xl">
                            Need something that isn&apos;t listed?
                        </h2>
                        <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">
                            Most of our work is custom: scrapers for one site, a sync between two tools, a dashboard for one team.
                            Describe it and you&apos;ll get a scope and a fixed quote.
                        </p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
                        <Button asChild size="lg" className="h-12 gap-2 px-6 text-base hover:shadow-glow-teal">
                            <Link href="/start-project">
                                Start a custom project
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </Link>
                        </Button>
                        <Button asChild size="lg" variant="outline" className="h-12 bg-card px-6 text-base">
                            <Link href="/contact">Ask a question</Link>
                        </Button>
                    </div>
                </div>
            </Section>
        </PublicPage>
    );
}
