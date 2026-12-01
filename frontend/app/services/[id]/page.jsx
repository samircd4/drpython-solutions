import ServiceDetailView from '@/components/marketplace/ServiceDetailView';
import { fetchPublicServiceByIdentifier } from '@/lib/services';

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
        const service = await fetchPublicServiceByIdentifier(id, { next: { revalidate: 300 } });
        const description = plain(service.description || service.aboutService || service.longDescription);
        const canonical = `/services/${encodeURIComponent(service.slug || service.id)}`;
        return {
            title: service.title,
            description: description || undefined,
            alternates: { canonical },
            openGraph: {
                title: service.title,
                description: description || undefined,
                url: canonical,
                // Only absolute URLs: relative /media paths live on the API host, not metadataBase.
                images: /^https?:\/\//.test(service.image || '') ? [{ url: service.image }] : undefined,
            },
        };
    } catch {
        return { title: 'Service' };
    }
}

export default async function ServiceDetailPage({ params }) {
    const { id } = await params;
    return <ServiceDetailView idOrSlug={id} />;
}
