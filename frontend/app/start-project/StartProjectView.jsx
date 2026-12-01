'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';
import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import PageIntro from '@/components/public/PageIntro';
import StartProjectForm from '@/components/start-project/StartProjectForm';
import { processSteps } from '@/lib/process';

// Rhythm: paper (intro), muted (form + what happens next), teal footer.
export default function StartProjectView() {
    // Prefill from the home page box or a case study ("Ask for something similar"): ?brief=...
    const initialBrief = (useSearchParams().get('brief') || '').slice(0, 2000);

    return (
        <PublicPage>
            <PageIntro
                label="Start a project"
                title="Tell us what you need"
                lede="Four short steps. You'll get questions or a first scope and a fixed price back."
            />

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <div className="grid gap-10 lg:grid-cols-12">
                    <div className="lg:col-span-8">
                        <StartProjectForm initialBrief={initialBrief} />
                    </div>

                    <aside className="space-y-8 lg:col-span-4" aria-labelledby="next-heading">
                        <div>
                            <h2 id="next-heading" className="text-lg font-semibold tracking-tight">
                                What happens next
                            </h2>
                            <ol className="mt-4 space-y-4">
                                {processSteps.slice(0, 2).map((s, i) => (
                                    <li key={s.title} className="flex gap-3">
                                        <span className="font-mono text-sm text-brand-ink">{String(i + 1).padStart(2, '0')}</span>
                                        <span>
                                            <span className="block font-medium text-foreground">{s.title}</span>
                                            <span className="text-muted-foreground">{s.body}</span>
                                        </span>
                                    </li>
                                ))}
                            </ol>
                            <Link
                                href="/our-process"
                                className="mt-4 inline-flex min-h-11 items-center gap-1 rounded-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                The full process
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </Link>
                        </div>
                        <div className="border-t border-border pt-8">
                            <p className="font-semibold text-foreground">Just a quick question?</p>
                            <p className="mt-1 text-muted-foreground">Use the short contact form instead.</p>
                            <Link
                                href="/contact"
                                className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                Contact us
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </Link>
                        </div>
                    </aside>
                </div>
            </Section>
        </PublicPage>
    );
}
