import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import PortfolioCatalog from '@/components/portfolio/PortfolioCatalog';

// Public design system v1 (locked, docs/06-design.md). Rhythm: paper (intro), muted (projects),
// paper (next step), then the teal footer.
export default function PortfolioView() {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 pb-12 md:pt-40 md:pb-16">
                <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-8">
                        <p className="text-sm font-medium text-brand-ink">Portfolio</p>
                        <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.05] tracking-tight text-balance md:text-7xl">
                            Work we&apos;ve shipped
                        </h1>
                    </div>
                    <p className="max-w-prose text-lg leading-relaxed text-muted-foreground lg:col-span-4">
                        Each case study covers the problem, what we built, the stack and what changed for the client.
                    </p>
                </div>
            </Section>

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <h2 className="sr-only">Projects</h2>
                <PortfolioCatalog />
            </Section>

            <Section>
                <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-7">
                        <h2 className="font-display text-3xl font-semibold leading-[1.15] tracking-tight text-balance md:text-5xl">
                            Have a similar job in mind?
                        </h2>
                        <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">
                            Describe what you do by hand today. You&apos;ll get questions or a first scope and a fixed price.
                        </p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
                        <Button asChild size="lg" className="h-12 gap-2 px-6 text-base hover:shadow-glow-teal">
                            <Link href="/start-project">
                                Start a project
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </Link>
                        </Button>
                        <Button asChild size="lg" variant="outline" className="h-12 bg-card px-6 text-base">
                            <Link href="/services">See fixed-price services</Link>
                        </Button>
                    </div>
                </div>
            </Section>
        </PublicPage>
    );
}
