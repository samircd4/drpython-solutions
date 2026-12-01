import ContactView from './ContactView';

export const metadata = {
    title: 'Contact',
    description: 'Email, phone or a short message to Dr Python Solutions. For a new project, the project form gets you a scope and a fixed price faster.',
    alternates: { canonical: '/contact' },
};

export default function ContactPage() {
    return <ContactView />;
}
