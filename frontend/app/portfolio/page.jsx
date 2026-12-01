import PortfolioView from './PortfolioView';

export const metadata = {
    title: 'Portfolio',
    description:
        'Case studies of Python projects we have shipped: web scraping pipelines, online stores, APIs and automation, with the problem, the build and the result.',
    alternates: { canonical: '/portfolio' },
};

export default function PortfolioPage() {
    return <PortfolioView />;
}
