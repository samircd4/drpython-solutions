import SectionHeading from '@/components/site/SectionHeading';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import { processSteps as steps } from '@/lib/process';

export default function HomeProcess() {
    return (
        <Section id="process" tone="teal">
            <SectionHeading index="04" label="Process" title="How a project runs">
                Four steps, the same every time. You always know what happens next and what it costs.
            </SectionHeading>

            <ol className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {steps.map((s, i) => (
                    <Reveal
                        as="li"
                        key={s.title}
                        delay={i * 0.05}
                        className="relative rounded-2xl border border-border bg-card p-6"
                    >
                        <span className="font-mono text-4xl font-medium text-brand-ink/25" aria-hidden="true">
                            {String(i + 1).padStart(2, '0')}
                        </span>
                        <h3 className="mt-6 text-lg font-semibold tracking-tight text-foreground">
                            <span className="sr-only">Step {i + 1}: </span>
                            {s.title}
                        </h3>
                        <p className="mt-2 leading-relaxed text-muted-foreground">{s.body}</p>
                    </Reveal>
                ))}
            </ol>
        </Section>
    );
}
