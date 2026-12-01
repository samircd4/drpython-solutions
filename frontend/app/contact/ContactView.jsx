import Link from 'next/link';
import { ArrowUpRight, LayoutDashboard, Mail, MapPin, Phone } from 'lucide-react';
import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import PageIntro from '@/components/public/PageIntro';
import ContactForm from '@/components/contact/ContactForm';
import { contact } from '@/lib/site-config';

const linkClass =
    'rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

// Rhythm: paper (intro), muted (details + form), teal footer.
export default function ContactView() {
    return (
        <PublicPage>
            <PageIntro
                label="Contact"
                title="Ask us anything"
                lede="A question about a service, a quote or a project in progress. Write here or use the details below."
            />

            <Section tone="muted" containerClassName="py-12 md:py-16">
                <div className="grid gap-10 lg:grid-cols-12">
                    <div className="space-y-8 lg:col-span-5">
                        <dl className="space-y-6">
                            <div className="flex gap-4">
                                <dt className="mt-0.5">
                                    <Mail className="size-5 text-brand-ink" aria-hidden="true" />
                                    <span className="sr-only">Email</span>
                                </dt>
                                <dd className="min-w-0 break-all">
                                    <a href={`mailto:${contact.email}`} className={linkClass}>
                                        {contact.email}
                                    </a>
                                </dd>
                            </div>
                            <div className="flex gap-4">
                                <dt className="mt-0.5">
                                    <Phone className="size-5 text-brand-ink" aria-hidden="true" />
                                    <span className="sr-only">Phone</span>
                                </dt>
                                <dd>
                                    <a href={contact.phoneHref} className={linkClass}>
                                        {contact.phone}
                                    </a>
                                </dd>
                            </div>
                            <div className="flex gap-4">
                                <dt className="mt-0.5">
                                    <MapPin className="size-5 text-brand-ink" aria-hidden="true" />
                                    <span className="sr-only">Location</span>
                                </dt>
                                <dd className="text-foreground">{contact.location}</dd>
                            </div>
                        </dl>

                        <div className="space-y-4 border-t border-border pt-8">
                            <div>
                                <p className="font-semibold text-foreground">Starting a project?</p>
                                <p className="mt-1 text-muted-foreground">
                                    The project form asks the right questions, so the first reply can include a scope and price.
                                </p>
                                <Link
                                    href="/start-project"
                                    className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    Start a project
                                    <ArrowUpRight className="size-4" aria-hidden="true" />
                                </Link>
                            </div>
                            <div>
                                <p className="font-semibold text-foreground">Already a client?</p>
                                <p className="mt-1 text-muted-foreground">Messages about an open project are fastest in your dashboard.</p>
                                <Link
                                    href="/dashboard"
                                    className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    <LayoutDashboard className="size-4" aria-hidden="true" />
                                    Open the dashboard
                                </Link>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-7">
                        <ContactForm />
                    </div>
                </div>
            </Section>
        </PublicPage>
    );
}
