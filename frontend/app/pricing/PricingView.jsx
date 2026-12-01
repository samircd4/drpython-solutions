import Link from 'next/link';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import PublicPage from '@/components/site/PublicPage';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';
import { everyProjectIncludes, plans, pricingFaqs } from '@/lib/pricing';

function PlanCard({ plan }) {
    const highlighted = Boolean(plan.badge);
    return (
        <article
            className={cn(
                'flex h-full flex-col rounded-2xl border bg-card p-6',
                highlighted ? 'border-primary ring-1 ring-primary' : 'border-border',
            )}
            aria-labelledby={`plan-${plan.id}`}
        >
            <div className="flex items-center justify-between gap-3">
                <h3 id={`plan-${plan.id}`} className="text-lg font-semibold tracking-tight text-foreground">
                    {plan.name}
                </h3>
                {plan.badge ? <Badge>{plan.badge}</Badge> : null}
            </div>
            <p className="mt-4">
                <span className="font-display text-4xl font-semibold tracking-tight text-foreground">{plan.price}</span>
                <span className="ml-2 text-sm text-muted-foreground">{plan.suffix}</span>
            </p>
            <p className="mt-3 leading-relaxed text-muted-foreground">{plan.description}</p>

            <ul className="mt-6 space-y-2.5 border-t border-border pt-6 text-sm">
                {plan.features.map((f) => (
                    <li key={f.text} className={cn('flex gap-2', f.included ? 'text-foreground' : 'text-muted-foreground')}>
                        {f.included ? (
                            <Check className="mt-0.5 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                        ) : (
                            <Minus className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                            <span className="sr-only">{f.included ? 'Included: ' : 'Not included: '}</span>
                            {f.text}
                        </span>
                    </li>
                ))}
            </ul>

            <Button asChild variant={highlighted ? 'default' : 'outline'} className="mt-8 h-11 w-full">
                <Link href={plan.ctaHref}>{plan.cta}</Link>
            </Button>
        </article>
    );
}

// Rhythm: paper (intro), muted (plans), paper (included), muted (FAQ), paper (next step), teal footer.
export default function PricingView() {
    return (
        <PublicPage>
            <PageIntro
                label="Pricing"
                title="Fixed prices, agreed before work starts"
                lede="All prices are one-time project fees — no hidden subscriptions."
            />

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <h2 className="sr-only">Plans</h2>
                <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                    {plans.map((plan, i) => (
                        <Reveal as="li" key={plan.id} delay={i * 0.05}>
                            <PlanCard plan={plan} />
                        </Reveal>
                    ))}
                </ul>
                <p className="mt-8 text-muted-foreground">
                    Looking for a single, smaller job?{' '}
                    <Link href="/services" className="font-medium text-brand-ink underline underline-offset-4">
                        Fixed-price services
                    </Link>{' '}
                    start lower and can be ordered online.
                </p>
            </Section>

            <Section>
                <SectionHeading index="01" label="Included" title="Every project includes" />
                <ul className="mt-12 grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
                    {everyProjectIncludes.map((item, i) => (
                        <Reveal as="li" key={item.title} delay={Math.min(i, 5) * 0.05} className="border-t border-border pt-6">
                            <h3 className="text-lg font-semibold tracking-tight text-foreground">{item.title}</h3>
                            <p className="mt-2 leading-relaxed text-muted-foreground">{item.desc}</p>
                        </Reveal>
                    ))}
                </ul>
            </Section>

            <Section tone="muted">
                <div className="grid gap-12 lg:grid-cols-12">
                    <SectionHeading index="02" label="FAQ" title="Payment, scope and timing" className="lg:col-span-4">
                        Anything else? Ask in the{' '}
                        <Link href="/contact" className="font-medium text-brand-ink underline underline-offset-4">
                            contact form
                        </Link>
                        .
                    </SectionHeading>
                    <Accordion type="single" collapsible defaultValue="faq-0" className="lg:col-span-8">
                        {pricingFaqs.map((f, i) => (
                            <AccordionItem key={f.q} value={`faq-${i}`}>
                                <AccordionTrigger className="py-6 text-base font-semibold text-foreground hover:no-underline md:text-lg">
                                    {f.q}
                                </AccordionTrigger>
                                <AccordionContent className="max-w-prose text-base leading-relaxed text-muted-foreground">
                                    {f.a}
                                </AccordionContent>
                            </AccordionItem>
                        ))}
                    </Accordion>
                </div>
            </Section>

            <NextStep
                title="Not sure which plan fits?"
                primary={{ href: '/start-project', label: 'Start a project' }}
                secondary={{ href: '/contact', label: 'Get in touch' }}
            >
                Tell us what you need and we&apos;ll recommend the right plan, or build a custom quote from scratch.
            </NextStep>
        </PublicPage>
    );
}
