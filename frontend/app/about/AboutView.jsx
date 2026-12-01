import { ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import PublicPage from '@/components/site/PublicPage';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';
import TrackRecord from '@/components/about/TrackRecord';
import { organizationSchema } from '@/lib/schemas';
import { contact } from '@/lib/site-config';

// Only verifiable facts: founder and profiles come from the site's JSON-LD (lib/schemas.js),
// contact details from lib/site-config.js, numbers live from the API (TrackRecord).
const founderName = organizationSchema.founder.name;
const profileLabel = (url) => {
    if (url.includes('linkedin.com')) return 'LinkedIn';
    if (url.includes('github.com')) return 'GitHub';
    if (url.includes('fiverr.com')) return 'Fiverr';
    return new URL(url).hostname;
};
const profiles = organizationSchema.sameAs.map((href) => ({ href, label: profileLabel(href) }));

const principles = [
    { title: 'Fixed price, written scope', body: 'You know what will be built and what it costs before work starts.' },
    { title: 'You see the work', body: 'Weekly demos on a staging link, and every project has its own client dashboard.' },
    { title: 'You talk to the engineer', body: 'Questions go to the person writing the code, not through an account manager.' },
    { title: 'You own the result', body: 'Source code, docs and credentials are handed over at the end. Support is optional.' },
];

// Rhythm: paper (intro), muted (who), paper (how), muted (next step), teal footer.
export default function AboutView() {
    return (
        <PublicPage>
            <PageIntro
                label="About"
                title="Python work, built to a fixed scope"
                lede="Dr Python Solutions builds scrapers, automations, APIs and online stores, and hands them over with the code."
            />

            <Section tone="muted">
                <div className="grid gap-12 lg:grid-cols-12">
                    <SectionHeading index="01" label="Who" title="Who's behind it" className="lg:col-span-5" />
                    <div className="lg:col-span-7">
                        <div className="rounded-2xl border border-border bg-card p-6 md:p-8">
                            <div className="flex items-center gap-4">
                                <Avatar className="size-14">
                                    <AvatarFallback className="bg-accent text-lg font-semibold text-brand-ink">
                                        {founderName
                                            .split(' ')
                                            .map((n) => n[0])
                                            .slice(0, 2)
                                            .join('')}
                                    </AvatarFallback>
                                </Avatar>
                                <div>
                                    <p className="text-xl font-semibold tracking-tight text-foreground">{founderName}</p>
                                    <p className="text-muted-foreground">Founder</p>
                                </div>
                            </div>
                            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
                                {profiles.map((p) => (
                                    <li key={p.href}>
                                        <a
                                            href={p.href}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex min-h-11 items-center gap-1 rounded-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        >
                                            {p.label}
                                            <ArrowUpRight className="size-4" aria-hidden="true" />
                                            <span className="sr-only"> (opens in a new tab)</span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                            <dl className="mt-6 grid gap-3 border-t border-border pt-6 text-foreground">
                                <div className="flex items-center gap-2">
                                    <dt>
                                        <MapPin className="size-4 text-brand-ink" aria-hidden="true" />
                                        <span className="sr-only">Location</span>
                                    </dt>
                                    <dd>{contact.location}</dd>
                                </div>
                                <div className="flex items-center gap-2">
                                    <dt>
                                        <Mail className="size-4 text-brand-ink" aria-hidden="true" />
                                        <span className="sr-only">Email</span>
                                    </dt>
                                    <dd className="min-w-0 break-all">
                                        <a href={`mailto:${contact.email}`} className="underline-offset-4 hover:underline">
                                            {contact.email}
                                        </a>
                                    </dd>
                                </div>
                                <div className="flex items-center gap-2">
                                    <dt>
                                        <Phone className="size-4 text-brand-ink" aria-hidden="true" />
                                        <span className="sr-only">Phone</span>
                                    </dt>
                                    <dd>
                                        <a href={contact.phoneHref} className="underline-offset-4 hover:underline">
                                            {contact.phone}
                                        </a>
                                    </dd>
                                </div>
                            </dl>
                        </div>
                        <TrackRecord className="mt-10" />
                    </div>
                </div>
            </Section>

            <Section>
                <SectionHeading index="02" label="How we work" title="Four things you can count on">
                    The same on a small fixed-price package and on a custom build.
                </SectionHeading>
                <ul className="mt-12 grid gap-6 md:grid-cols-2">
                    {principles.map((p, i) => (
                        <Reveal as="li" key={p.title} delay={i * 0.05} className="border-t border-border pt-6">
                            <span className="font-mono text-sm text-brand-ink">{String(i + 1).padStart(2, '0')}</span>
                            <h3 className="mt-3 text-xl font-semibold tracking-tight text-foreground">{p.title}</h3>
                            <p className="mt-2 max-w-prose leading-relaxed text-muted-foreground">{p.body}</p>
                        </Reveal>
                    ))}
                </ul>
            </Section>

            <NextStep
                tone="muted"
                title="Have something in mind?"
                primary={{ href: '/start-project', label: 'Start a project' }}
                secondary={{ href: '/our-process', label: 'See how we work' }}
            >
                Describe it in your own words. You&apos;ll get questions or a first scope and a fixed price.
            </NextStep>
        </PublicPage>
    );
}
