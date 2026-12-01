import PricingView from './PricingView';

export const metadata = {
    title: 'Pricing',
    description:
        'One-time, fixed-scope prices for web scraping, e-commerce, APIs and automation: Starter, Professional, Enterprise and custom quotes. No hidden subscriptions.',
    alternates: { canonical: '/pricing' },
};

export default function PricingPage() {
    return <PricingView />;
}
