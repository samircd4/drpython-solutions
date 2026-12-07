import { cache } from 'react';
import { notFound } from 'next/navigation';
import JsonLd from '@/components/JsonLd';
import SellerProfileView from '@/components/sellers/SellerProfileView';
import { fetchPublicSeller } from '@/lib/public-fetch';
import { SITE_URL } from '@/lib/site';

// `cache` makes generateMetadata and the page share one request. Not cached across
// requests: a seller who goes private or is hidden by staff must 404 at once.
const getSeller = cache(async (slug) => {
    try {
        return { seller: await fetchPublicSeller(slug, { cache: 'no-store' }) };
    } catch (err) {
        return { seller: null, missing: err?.status === 404 };
    }
});

const plain = (text = '', max = 160) => {
    const s = String(text).replace(/\s+/g, ' ').trim();
    return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};

const absolute = (url) => (/^https?:\/\//.test(url || '') ? url : undefined);

export async function generateMetadata({ params }) {
    const { slug } = await params;
    const { seller } = await getSeller(slug);
    if (!seller) return { title: 'Seller' };
    const title = seller.title_headline ? `${seller.name}: ${seller.title_headline}` : seller.name;
    const description = plain(seller.bio || seller.title_headline) || undefined;
    const canonical = `/sellers/${encodeURIComponent(seller.slug)}`;
    const image = absolute(seller.avatar_url);
    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            type: 'profile',
            title,
            description,
            url: canonical,
            images: image ? [{ url: image }] : undefined,
        },
    };
}

function profileJsonLd(seller) {
    const url = `${SITE_URL}/sellers/${encodeURIComponent(seller.slug)}`;
    const reviews = Number(seller.reviews_count ?? 0);
    return {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url,
        dateCreated: seller.joined_at || undefined,
        mainEntity: {
            '@type': 'Person',
            name: seller.name,
            url,
            description: plain(seller.bio || seller.title_headline, 300) || undefined,
            jobTitle: seller.title_headline || undefined,
            image: absolute(seller.avatar_url),
            knowsAbout: seller.skills?.length ? seller.skills : undefined,
            knowsLanguage: seller.languages?.length
                ? seller.languages.map((l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean)
                : undefined,
            // Only real ratings: no aggregateRating until a client has reviewed the seller.
            aggregateRating:
                reviews > 0 && Number(seller.rating) > 0
                    ? {
                          '@type': 'AggregateRating',
                          ratingValue: Number(seller.rating).toFixed(1),
                          reviewCount: reviews,
                          bestRating: 5,
                          worstRating: 1,
                      }
                    : undefined,
        },
    };
}

export default async function SellerProfilePage({ params }) {
    const { slug } = await params;
    const { seller, missing } = await getSeller(slug);
    if (missing) notFound();

    return (
        <>
            {seller ? <JsonLd data={profileJsonLd(seller)} /> : null}
            <SellerProfileView slug={slug} initialSeller={seller} />
        </>
    );
}
