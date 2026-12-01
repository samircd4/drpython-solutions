import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Section from '@/components/site/Section';

/**
 * Closing call to action of an inner public page. Paper or muted only: the footer
 * below is teal, and two teal blocks must not touch (design system rhythm rule).
 */
export default function NextStep({ tone = 'paper', title, children, primary, secondary }) {
    return (
        <Section tone={tone}>
            <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-7">
                    <h2 className="font-display text-3xl font-semibold leading-[1.15] tracking-tight text-balance md:text-5xl">
                        {title}
                    </h2>
                    {children ? (
                        <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">{children}</p>
                    ) : null}
                </div>
                <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
                    {primary ? (
                        <Button asChild size="lg" className="h-12 gap-2 px-6 text-base hover:shadow-glow-teal">
                            <Link href={primary.href}>
                                {primary.label}
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </Link>
                        </Button>
                    ) : null}
                    {secondary ? (
                        <Button asChild size="lg" variant="outline" className="h-12 bg-card px-6 text-base">
                            <Link href={secondary.href}>{secondary.label}</Link>
                        </Button>
                    ) : null}
                </div>
            </div>
        </Section>
    );
}
