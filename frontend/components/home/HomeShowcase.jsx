import Image from 'next/image';
import { Check } from 'lucide-react';
import dashboardScreenshot from '@/public/images/mockups/dashboard-screenshot.png';
import SectionHeading from '@/components/site/SectionHeading';
import Section from '@/components/site/Section';

const points = [
    { title: 'Stages and milestones', body: 'See where the project is and what ships next.' },
    { title: 'Files and messages', body: 'Deliverables, feedback and decisions in one thread.' },
    { title: 'Invoices', body: 'Pay each milestone by card when you approve it.' },
];

// Paper section by default (also used on /our-process); the screenshot itself is dark UI, so it carries its own contrast.
export default function HomeShowcase({ index = '05', tone = 'paper' }) {
    return (
        <Section id="dashboard" tone={tone}>
            <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
                <SectionHeading
                    index={index}
                    label="Client dashboard"
                    title="Every project gets its own dashboard"
                    className="lg:col-span-7"
                >
                    No status meetings to chase. Log in and see the same thing we see.
                </SectionHeading>

                <ul className="grid gap-4 lg:col-span-5">
                    {points.map((p) => (
                        <li key={p.title} className="flex gap-3">
                            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-brand-ink">
                                <Check className="size-4" aria-hidden="true" />
                            </span>
                            <p>
                                <span className="font-semibold text-foreground">{p.title}.</span>{' '}
                                <span className="text-muted-foreground">{p.body}</span>
                            </p>
                        </li>
                    ))}
                </ul>
            </div>

            <figure className="mt-14 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/15">
                <Image
                    src={dashboardScreenshot}
                    alt="DrPython client dashboard showing a project's stage, milestones and invoices"
                    sizes="(min-width: 1280px) 1216px, 100vw"
                    className="h-auto w-full"
                    placeholder="blur"
                />
            </figure>
        </Section>
    );
}
