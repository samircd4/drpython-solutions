import SitemapView from '@/components/public/SitemapView';
import { getSitemapContent, SITEMAP_GROUPS, STATIC_ROUTES } from '@/lib/sitemap-data';

export const metadata = {
    title: 'Sitemap',
    description: 'Every public page on Dr Python Solutions: services, portfolio projects, articles and company pages.',
    alternates: { canonical: '/sitemap' },
};

// Same window as /sitemap.xml; a section that failed to load is retried within a minute.
export const revalidate = 3600;

export default async function SitemapPage() {
    const content = await getSitemapContent();

    const groups = SITEMAP_GROUPS.map(({ key, title }) => ({
        key,
        title,
        failed: content.failed.includes(key),
        links: [
            ...STATIC_ROUTES.filter((route) => route.group === key),
            ...(content[key] || []),
        ].map(({ path, title: label }) => ({ href: path, label })),
    }));

    return <SitemapView groups={groups} />;
}
