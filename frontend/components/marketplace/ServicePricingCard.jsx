'use client';

import Link from 'next/link';
import { ArrowRight, Check, Clock, RotateCcw } from 'lucide-react';
import MessageSellerButton from '@/components/chat/MessageSellerButton';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatPrice } from '@/lib/service-utils';

/**
 * Package picker: tier tabs, what's included, and the order button. "Ask a question first"
 * opens the conversation with the seller (`sellerRef`), through sign-in for visitors, like
 * "Message seller"; with no seller it falls back to the Contact page.
 */
export default function ServicePricingCard({ tiers, activeKey, onTierChange, onOrder, sellerRef, ref }) {
    const tier = tiers.find((t) => t.key === activeKey) ?? tiers[0];

    if (!tier) {
        return (
            <div ref={ref} className="rounded-2xl border border-border bg-card p-6">
                <h2 className="text-lg font-semibold">Pricing on request</h2>
                <p className="mt-2 text-muted-foreground">This service doesn&apos;t have fixed packages yet. Tell us what you need and we&apos;ll quote it.</p>
                <Button asChild className="mt-6 h-11 w-full">
                    <Link href="/start-project">Request a quote</Link>
                </Button>
            </div>
        );
    }

    const details = (
        <div className="p-6">
            <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-lg font-semibold tracking-tight">{tier.title}</h3>
                <p className="font-mono text-3xl font-semibold text-foreground">{formatPrice(tier.price)}</p>
            </div>
            {tier.desc ? <p className="mt-3 leading-relaxed text-muted-foreground">{tier.desc}</p> : null}

            <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 font-mono text-sm text-foreground">
                {tier.delivery ? (
                    <div className="flex items-center gap-2">
                        <dt>
                            <Clock className="size-4 text-brand-ink" aria-hidden="true" />
                            <span className="sr-only">Delivery</span>
                        </dt>
                        <dd>{tier.delivery}</dd>
                    </div>
                ) : null}
                {tier.revisions != null ? (
                    <div className="flex items-center gap-2">
                        <dt>
                            <RotateCcw className="size-4 text-brand-ink" aria-hidden="true" />
                            <span className="sr-only">Revisions</span>
                        </dt>
                        <dd>
                            {tier.revisions} revision{Number(tier.revisions) === 1 ? '' : 's'}
                        </dd>
                    </div>
                ) : null}
            </dl>

            {tier.features.length ? (
                <ul className="mt-5 space-y-2 border-t border-border pt-5">
                    {tier.features.map((f) => (
                        <li key={f} className="flex gap-2 text-sm leading-relaxed">
                            <Check className="mt-0.5 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                            <span>{f}</span>
                        </li>
                    ))}
                </ul>
            ) : null}

            <Button className="mt-6 h-12 w-full gap-2 text-base hover:shadow-glow-teal" onClick={onOrder}>
                Continue · {formatPrice(tier.price)}
                <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
            {sellerRef ? (
                <MessageSellerButton sellerRef={sellerRef} variant="ghost" className="mt-2 h-11 w-full gap-2" label="Ask a question first" />
            ) : (
                <Button asChild variant="ghost" className="mt-2 h-11 w-full">
                    <Link href="/contact">Ask a question first</Link>
                </Button>
            )}
        </div>
    );

    return (
        <section ref={ref} aria-labelledby="packages-heading" className="overflow-hidden rounded-2xl border border-border bg-card">
            <h2 id="packages-heading" className="sr-only">
                Packages
            </h2>
            {tiers.length > 1 ? (
                <Tabs value={tier.key} onValueChange={onTierChange} className="gap-0">
                    <div className="border-b border-border p-2">
                        <TabsList className="grid h-11 w-full bg-muted p-1" style={{ gridTemplateColumns: `repeat(${tiers.length}, minmax(0, 1fr))` }}>
                            {tiers.map((t) => (
                                <TabsTrigger key={t.key} value={t.key} className="h-9 capitalize">
                                    {t.key}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </div>
                    {/* The tier details are the tab panel, so the active tab's aria-controls points at a real element. */}
                    <TabsContent value={tier.key} className="focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset">
                        {details}
                    </TabsContent>
                </Tabs>
            ) : (
                details
            )}
        </section>
    );
}
