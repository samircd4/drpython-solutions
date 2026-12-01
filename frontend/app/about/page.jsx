import AboutView from './AboutView';

export const metadata = {
    title: 'About',
    description:
        'Dr Python Solutions builds scrapers, automations, APIs and online stores to a fixed scope and hands them over with the code. Who runs it and how we work.',
    alternates: { canonical: '/about' },
};

export default function AboutPage() {
    return <AboutView />;
}
