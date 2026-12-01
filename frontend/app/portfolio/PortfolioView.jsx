import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';
import PortfolioCatalog from '@/components/portfolio/PortfolioCatalog';

// Public design system v1 (locked, docs/06-design.md). Rhythm: paper (intro), muted (projects),
// paper (next step), then the teal footer.
export default function PortfolioView() {
    return (
        <PublicPage>
            <PageIntro
                label="Portfolio"
                title="Work we've shipped"
                lede="Each case study covers the problem, what we built, the stack and what changed for the client."
            />

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <h2 className="sr-only">Projects</h2>
                <PortfolioCatalog />
            </Section>

            <NextStep
                title="Have a similar job in mind?"
                primary={{ href: '/start-project', label: 'Start a project' }}
                secondary={{ href: '/services', label: 'See fixed-price services' }}
            >
                Describe what you do by hand today. You&apos;ll get questions or a first scope and a fixed price.
            </NextStep>
        </PublicPage>
    );
}
