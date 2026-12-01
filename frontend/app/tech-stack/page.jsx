import { Badge } from '@/components/ui/badge';
import PublicPage from '@/components/site/PublicPage';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';

export const metadata = {
    title: 'Tech stack',
    description:
        'The tools we build with: Python, Django and FastAPI on the backend, Scrapy and Playwright for scraping, Next.js and Shopify on the front, Docker for deployment.',
    alternates: { canonical: '/tech-stack' },
};

const groups = [
    {
        name: 'Backend and data',
        use: 'APIs, background jobs and the databases behind them.',
        tools: ['Python', 'Django', 'FastAPI', 'Celery', 'Redis', 'PostgreSQL', 'OAuth2'],
    },
    {
        name: 'Scraping and automation',
        use: 'Collecting data on a schedule and replacing manual exports and copy-paste.',
        tools: ['Scrapy', 'Playwright', 'Scheduled jobs', 'LLM APIs'],
    },
    {
        name: 'Frontend and stores',
        use: 'Dashboards, marketing sites and online stores, with payments.',
        tools: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'Framer Motion', 'Shopify', 'Stripe'],
    },
    {
        name: 'Infrastructure',
        use: 'Packaging, deploying and running what we build.',
        tools: ['Docker', 'AWS', 'Kubernetes', 'Terraform', 'CI/CD'],
    },
];

// What this website runs on (from the repo: backend/pyproject.toml, frontend/package.json, docker-compose.yml).
const thisSite = [
    { part: 'API', tools: 'Django, Django REST Framework, Simple JWT' },
    { part: 'Live chat', tools: 'Django Channels, Redis' },
    { part: 'Payments', tools: 'Stripe Checkout' },
    { part: 'Frontend', tools: 'Next.js, React, TanStack Query, shadcn/ui' },
    { part: 'Hosting', tools: 'Docker Compose on a VPS' },
];

// Rhythm: paper (intro), muted (stack), paper (this site), muted (next step), teal footer.
export default function TechStackPage() {
    return (
        <PublicPage>
            <PageIntro
                label="Tech stack"
                title="Tools we build with"
                lede="Mostly Python, with Next.js on the front. We pick from this list per project instead of using everything everywhere."
            />

            <Section tone="muted">
                <SectionHeading index="01" label="Stack" title="By kind of work" />
                <ul className="mt-12 grid gap-6 md:grid-cols-2">
                    {groups.map((g, i) => (
                        <Reveal as="li" key={g.name} delay={i * 0.05} className="rounded-2xl border border-border bg-card p-6 md:p-8">
                            <h3 className="text-xl font-semibold tracking-tight text-foreground">{g.name}</h3>
                            <p className="mt-2 leading-relaxed text-muted-foreground">{g.use}</p>
                            <ul className="mt-6 flex flex-wrap gap-2">
                                {g.tools.map((t) => (
                                    <li key={t}>
                                        <Badge variant="secondary" className="font-mono font-normal">
                                            {t}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        </Reveal>
                    ))}
                </ul>
            </Section>

            <Section>
                <div className="grid gap-12 lg:grid-cols-12">
                    <SectionHeading index="02" label="Example" title="What this website runs on" className="lg:col-span-5">
                        The site you are on, including the client dashboard, live chat and checkout, is built on the same stack.
                    </SectionHeading>
                    <dl className="divide-y divide-border border-y border-border lg:col-span-7">
                        {thisSite.map((row) => (
                            <div key={row.part} className="grid gap-1 py-5 sm:grid-cols-3">
                                <dt className="font-medium text-foreground">{row.part}</dt>
                                <dd className="font-mono text-sm text-muted-foreground sm:col-span-2 sm:text-base">{row.tools}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </Section>

            <NextStep
                tone="muted"
                title="Not sure what your project needs?"
                primary={{ href: '/start-project', label: 'Describe your project' }}
                secondary={{ href: '/contact', label: 'Ask a question' }}
            >
                Tell us what you want to automate or build. We&apos;ll suggest a stack and a fixed price.
            </NextStep>
        </PublicPage>
    );
}
