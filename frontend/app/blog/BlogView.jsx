import JsonLd from '@/components/JsonLd';
import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import PageIntro from '@/components/public/PageIntro';
import NextStep from '@/components/public/NextStep';
import BlogCatalog from '@/components/blog/BlogCatalog';

import { SITE_URL as SITE } from '@/lib/site';

function blogJsonLd(posts) {
    return {
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: 'Dr Python Engineering Journal',
        description:
            'Insights, technical briefings, and architecture breakdowns on web scraping, AI automation, and high-velocity backend engineering.',
        url: `${SITE}/blog`,
        publisher: {
            '@type': 'Organization',
            name: 'Dr Python Solutions',
            logo: { '@type': 'ImageObject', url: `${SITE}/images/logo/logo.png` },
        },
        blogPost: posts.map((post) => ({
            '@type': 'BlogPosting',
            headline: post.title,
            datePublished: post.published_at || post.created_at,
            author: { '@type': 'Person', name: post.author_username || 'Dr Python' },
            url: `${SITE}/blog/${post.slug || post.id}`,
        })),
    };
}

// Rhythm: paper (intro), muted (posts), paper (next step), teal footer.
export default function BlogView({ posts = [] }) {
    return (
        <PublicPage>
            <JsonLd data={blogJsonLd(posts)} />
            <PageIntro
                label="Journal"
                title="Notes from the work"
                lede="Write-ups on scraping, automation and the backends behind them, with the code."
            />

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <h2 className="sr-only">Posts</h2>
                <BlogCatalog />
            </Section>

            <NextStep
                title="Want this built for you?"
                primary={{ href: '/start-project', label: 'Start a project' }}
                secondary={{ href: '/portfolio', label: 'See case studies' }}
            >
                If a post describes a problem you have, describe yours. You&apos;ll get questions or a first scope and a fixed price.
            </NextStep>
        </PublicPage>
    );
}
