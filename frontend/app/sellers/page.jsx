import { Suspense } from 'react';
import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';
import SellerDirectory from '@/components/sellers/SellerDirectory';

export const metadata = {
    title: 'Sellers',
    description:
        'Browse the Python developers who deliver our services. Filter by skill and level, read client reviews and contact a seller directly.',
    alternates: { canonical: '/sellers' },
};

// Public design system v1 (locked, docs/06-design.md). Rhythm: paper (intro), muted (directory), paper (next step).
export default function SellersPage() {
    return (
        <PublicPage>
            <PageIntro
                label="Sellers"
                title="The people who do the work"
                lede="Every seller here has a public profile with their skills, past projects and reviews from clients. Pick someone and message them directly."
            />

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <h2 className="sr-only">Browse sellers</h2>
                {/* useSearchParams needs a Suspense boundary so the route can still be prerendered. */}
                <Suspense fallback={null}>
                    <SellerDirectory />
                </Suspense>
            </Section>

            <NextStep
                title="Not sure who fits?"
                primary={{ href: '/start-project', label: 'Start a project' }}
                secondary={{ href: '/services', label: 'Browse services' }}
            >
                Send us a brief and we&apos;ll match it to the right seller, with a scope and a fixed quote.
            </NextStep>
        </PublicPage>
    );
}
