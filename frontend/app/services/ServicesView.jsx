import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';
import ServiceCatalog from '@/components/marketplace/ServiceCatalog';

// Public design system v1 (locked, docs/06-design.md). Rhythm: paper (intro), muted (catalogue), paper (custom work),
// then the teal footer.
export default function ServicesView() {
    return (
        <PublicPage>
            <PageIntro
                label="Services"
                title="Fixed-price packages for Python work"
                lede="Each service comes in up to three packages with a set price, delivery time and number of revisions. Pay through Stripe and follow the work in your dashboard."
            />

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <h2 className="sr-only">Browse services</h2>
                <ServiceCatalog />
            </Section>

            <NextStep
                title="Need something that isn't listed?"
                primary={{ href: '/start-project', label: 'Start a custom project' }}
                secondary={{ href: '/contact', label: 'Ask a question' }}
            >
                Most of our work is custom: scrapers for one site, a sync between two tools, a dashboard for one team.
                Describe it and you&apos;ll get a scope and a fixed quote.
            </NextStep>
        </PublicPage>
    );
}
