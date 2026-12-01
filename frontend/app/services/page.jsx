import ServicesView from './ServicesView';

export const metadata = {
    title: 'Services and packages',
    description:
        'Fixed-price Python packages for web scraping, price monitoring, online stores, APIs and automation. Compare Basic, Standard and Premium tiers and order online.',
    alternates: { canonical: '/services' },
};

export default function ServicesPage() {
    return <ServicesView />;
}
