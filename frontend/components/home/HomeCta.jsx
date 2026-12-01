import Link from 'next/link';
import HomeCtaForm from './HomeCtaForm';

export default function HomeCta() {
    return (
        <section id="start" className="px-4 pb-20 sm:px-6 md:pb-28 lg:px-8">
            {/* Teal card on the light page. */}
            <div className="theme-teal mx-auto max-w-7xl overflow-hidden rounded-3xl bg-background px-6 py-14 text-foreground sm:px-12 md:py-20">
                <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
                    <div className="lg:col-span-6">
                        <h2 className="font-display text-4xl font-semibold leading-[1.1] tracking-tight text-balance md:text-6xl">
                            Got a spreadsheet, a site or a chore you&apos;d like a script to handle?
                        </h2>
                        <p className="mt-6 max-w-prose text-lg leading-relaxed text-muted-foreground">
                            Describe it in your own words. We&apos;ll reply with questions or a first scope and price.
                        </p>
                        <p className="mt-6 text-muted-foreground">
                            Prefer email?{' '}
                            <Link href="/contact" className="font-medium text-brand-ink underline underline-offset-4">
                                Send us a message
                            </Link>
                            .
                        </p>
                    </div>
                    <div className="lg:col-span-6">
                        <HomeCtaForm />
                    </div>
                </div>
            </div>
        </section>
    );
}
