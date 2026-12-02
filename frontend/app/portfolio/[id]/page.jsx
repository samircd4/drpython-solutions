import ProjectDetailView from '@/components/portfolio/ProjectDetailView';
import { fetchPublicPortfolioItem } from '@/lib/public-fetch';

const plain = (text = '', max = 160) => {
    const s = String(text)
        .replace(/[#*_`>[\]()!-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

export async function generateMetadata({ params }) {
    const { id } = await params;
    try {
        const project = await fetchPublicPortfolioItem(id, { next: { revalidate: 300 } });
        const description = plain(project.description || project.challenge || project.content_markdown);
        const canonical = `/portfolio/${encodeURIComponent(project.slug || project.id)}`;
        // Only absolute URLs: relative /media paths live on the API host, not metadataBase.
        const image = [project.cover_url, project.image, project.cover_image_url].find((u) => /^https?:\/\//.test(u || ''));
        return {
            title: project.title,
            description: description || undefined,
            alternates: { canonical },
            openGraph: {
                type: 'article',
                title: project.title,
                description: description || undefined,
                url: canonical,
                images: image ? [{ url: image }] : undefined,
            },
        };
    } catch {
        return { title: 'Case study' };
    }
}

export default async function PortfolioDetailPage({ params }) {
    const { id } = await params;
    return <ProjectDetailView idOrSlug={id} />;
}
