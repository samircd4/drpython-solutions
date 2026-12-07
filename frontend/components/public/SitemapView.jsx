import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import PublicPage from '@/components/site/PublicPage';
import PageIntro from '@/components/public/PageIntro';
import Section from '@/components/site/Section';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Human-readable sitemap: one card per section, every public page as a link. */
export default function SitemapView({ groups }) {
    return (
        <PublicPage>
            <PageIntro
                label="Sitemap"
                title="Every page, in one place."
                lede="Services, case studies, articles and company pages. Crawlers can use /sitemap.xml."
            />
            <Section containerClassName="pt-0 md:pt-0">
                <div className="grid gap-6 md:grid-cols-2">
                    {groups.map((group) => (
                        <Card key={group.key}>
                            <CardHeader>
                                <CardTitle role="heading" aria-level={2} className="font-display text-2xl tracking-tight">
                                    {group.title}
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ul className="divide-y divide-border">
                                    {group.links.map((link) => (
                                        <li key={link.href}>
                                            <Link
                                                href={link.href}
                                                prefetch={false}
                                                className="group flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-sm py-2 text-foreground transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                            >
                                                <span className="min-w-0 break-words">{link.label}</span>
                                                <ArrowUpRight
                                                    aria-hidden="true"
                                                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-ink motion-reduce:transition-none motion-reduce:group-hover:transform-none"
                                                />
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                                {group.failed ? (
                                    <p className="mt-4 text-sm text-muted-foreground">
                                        The rest of this list is temporarily unavailable. Please check back shortly.
                                    </p>
                                ) : null}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </Section>
        </PublicPage>
    );
}
