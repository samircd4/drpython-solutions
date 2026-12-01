import BlogView from './BlogView';
import { fetchPublicJson } from '@/lib/public-fetch';

export const metadata = {
    title: 'Journal',
    description:
        'Technical write-ups on web scraping, automation, APIs and the backends behind them, from Dr Python Solutions.',
    alternates: { canonical: '/blog' },
};

// Posts for the Blog JSON-LD only (the list itself loads client-side). The list endpoint
// doesn't count views, so fetching it here is safe; failures just leave the JSON-LD empty.
async function postsForJsonLd() {
    try {
        const data = await fetchPublicJson('/public/blog/', { next: { revalidate: 300 } });
        return Array.isArray(data) ? data : data?.results ?? [];
    } catch {
        return [];
    }
}

export default async function BlogPage() {
    return <BlogView posts={await postsForJsonLd()} />;
}
