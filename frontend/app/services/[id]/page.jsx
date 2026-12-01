import { cache } from 'react';
import ServiceDetailView from '@/components/marketplace/ServiceDetailView';
import { fetchPublicServiceByIdentifier } from '@/lib/services';

// Every GET of a service detail counts a view. `cache` makes generateMetadata and the
// page share one request, and the client gets it as initialData, so a visit counts once.
const getService = cache(async (id) => {
    try {
        return await fetchPublicServiceByIdentifier(id, { cache: 'no-store' });
    } catch {
        return null; // 404 or API down: the client view shows the right state
    }
});

const plain = (text = '', max = 160) => {
    const s = String(text)
        .replace(/[#*_`>[\]()!-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

export async function generateMetadata({ params }) {
    const { id } = await params;
    const service = await getService(id);
    if (!service) return { title: 'Service' };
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
}

export default async function ServiceDetailPage({ params }) {
    const { id } = await params;
    return <ServiceDetailView idOrSlug={id} initialService={await getService(id)} />;
}
