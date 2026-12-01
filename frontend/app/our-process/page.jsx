import { Check } from 'lucide-react';
import PublicPage from '@/components/site/PublicPage';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';
import HomeShowcase from '@/components/home/HomeShowcase';
import { processSteps } from '@/lib/process';

export const metadata = {
    title: 'How we work',
    description:
        'How a project runs: a scope call with a fixed price, weekly demos in milestones, launch with monitoring, and a full hand-over of code, docs and credentials.',
    alternates: { canonical: '/our-process' },
};

// Payment facts mirror backend/apps/billing/services.py (deposit rule) and the client dashboard.
const payment = [
    { title: 'Fixed price first', body: 'You approve the scope and the price before any work starts.' },
    { title: 'Deposit, then the rest', body: 'Orders of $100 or more start with a 50% deposit. Smaller orders are paid in full upfront.' },
    { title: 'Card payments through Stripe', body: 'Invoices appear in your dashboard and are paid by card on Stripe Checkout.' },
];

// Rhythm: paper (intro), muted (steps), paper (dashboard), muted (payment), paper (next step), teal footer.
export default function OurProcessPage() {
    return (
        <PublicPage>
            <PageIntro
                label="How we work"
                title="How a project runs"
                lede="Four steps, the same every time. You always know what happens next and what it costs."
            />

            <Section tone="muted">
                <SectionHeading index="01" label="Steps" title="From first call to hand-over" />
                <ol className="mt-12 divide-y divide-border border-y border-border">
                    {processSteps.map((step, i) => (
                        <Reveal as="li" key={step.title} delay={i * 0.05} className="grid gap-6 py-10 md:grid-cols-12">
                            <span className="font-mono text-4xl font-medium text-brand-ink/40 md:col-span-2" aria-hidden="true">
                                {String(i + 1).padStart(2, '0')}
                            </span>
                            <div className="md:col-span-6">
                                <h3 className="text-2xl font-semibold tracking-tight text-foreground">
                                    <span className="sr-only">Step {i + 1}: </span>
                                    {step.title}
                                </h3>
                                <p className="mt-3 max-w-prose text-lg leading-relaxed text-muted-foreground">{step.body}</p>
                            </div>
                            <div className="md:col-span-4">
                                <p className="text-sm font-medium text-brand-ink">You get</p>
                                <ul className="mt-3 space-y-2">
                                    {step.youGet.map((item) => (
                                        <li key={item} className="flex gap-2 text-foreground">
                                            <Check className="mt-1 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </Reveal>
                    ))}
                </ol>
            </Section>

            <HomeShowcase index="02" />

            <Section tone="muted">
                <SectionHeading index="03" label="Payment" title="How you pay">
                    Prices are fixed per scope, and every payment goes through your dashboard.
                </SectionHeading>
                <ul className="mt-12 grid gap-6 md:grid-cols-3">
                    {payment.map((p, i) => (
                        <Reveal as="li" key={p.title} delay={i * 0.05} className="rounded-2xl border border-border bg-card p-6">
                            <h3 className="text-lg font-semibold tracking-tight">{p.title}</h3>
                            <p className="mt-2 leading-relaxed text-muted-foreground">{p.body}</p>
                        </Reveal>
                    ))}
                </ul>
            </Section>

            <NextStep
                title="Ready for a scope call?"
                primary={{ href: '/start-project', label: 'Start a project' }}
                secondary={{ href: '/services', label: 'Browse fixed-price services' }}
            >
                Tell us what you need. You&apos;ll get questions or a first scope and a fixed price.
            </NextStep>
        </PublicPage>
    );
}
