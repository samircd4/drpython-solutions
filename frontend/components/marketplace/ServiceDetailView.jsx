'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Eye, Heart, Share2, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFullMediaUrl } from '@/lib/api';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import SellerByline from '@/components/sellers/SellerByline';
import MessageSellerButton from '@/components/chat/MessageSellerButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import Markdown from '@/components/content/Markdown';
import PublicPage from '@/components/site/PublicPage';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import Reveal from '@/components/site/Reveal';
import ShareModal from '@/components/ShareModal';
import OrderDialog from './OrderDialog';
import ServiceCompare from './ServiceCompare';
import ServiceGallery from './ServiceGallery';
import ServicePricingCard from './ServicePricingCard';
import ServiceReviews from './ServiceReviews';
import { usePublicService, useSavedServices } from '@/hooks/usePublicServices';
import { usePublicReviews } from '@/hooks/usePublicReviews';
import { useMe } from '@/hooks/useMe';
import { loginHref } from '@/lib/schemas/auth';
import { availableTiers, formatPrice, mergeServiceReviews, ratingSummary, serviceHref, serviceImages } from '@/lib/service-utils';

function DetailSkeleton() {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 md:pt-40" aria-busy="true" aria-label="Loading service">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="mt-6 h-12 w-full max-w-3xl" />
                <Skeleton className="mt-3 h-12 w-2/3 max-w-xl" />
                <div className="mt-10 grid gap-8 lg:grid-cols-12">
                    <Skeleton className="aspect-[16/10] rounded-2xl lg:col-span-7" />
                    <Skeleton className="h-96 rounded-2xl lg:col-span-5" />
                </div>
            </Section>
        </PublicPage>
    );
}

function NotFound({ notFound }) {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 md:pt-40">
                <div className="max-w-xl">
                    <p className="font-mono text-sm text-brand-ink">{notFound ? '404' : 'Error'}</p>
                    <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight md:text-5xl">
                        {notFound ? 'This service isn’t available' : 'This service couldn’t load'}
                    </h1>
                    <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                        {notFound
                            ? 'It may have been renamed or unpublished. The full list is one click away.'
                            : 'Check your connection and reload the page.'}
                    </p>
                    <Button asChild className="mt-8 h-11 gap-2">
                        <Link href="/services">
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            All services
                        </Link>
                    </Button>
                </div>
            </Section>
        </PublicPage>
    );
}

/** Watches the pricing card and the page end to decide when the mobile order bar shows. */
function useMobileBar(cardRef, endRef, ready) {
    const [cardAbove, setCardAbove] = useState(false);
    const [atEnd, setAtEnd] = useState(false);

    useEffect(() => {
        const card = cardRef.current;
        const end = endRef.current;
        if (!card || !end || typeof IntersectionObserver === 'undefined') return undefined;
        const cardObs = new IntersectionObserver(([e]) => setCardAbove(!e.isIntersecting && e.boundingClientRect.top < 0));
        const endObs = new IntersectionObserver(([e]) => setAtEnd(e.isIntersecting || e.boundingClientRect.top < 0));
        cardObs.observe(card);
        endObs.observe(end);
        return () => {
            cardObs.disconnect();
            endObs.disconnect();
        };
    }, [cardRef, endRef, ready]);

    return cardAbove && !atEnd;
}

export default function ServiceDetailView({ idOrSlug, initialService }) {
    const { data: service, isPending, isError, error } = usePublicService(idOrSlug, initialService);
    const { data: publicReviews, isSuccess: reviewsLoaded } = usePublicReviews(
        { service_id: service?.id, limit: 100 },
        { enabled: Boolean(service?.id) },
    );
    const saved = useSavedServices();
    const [tierKey, setTierKey] = useState(null);
    const [orderOpen, setOrderOpen] = useState(false);
    const router = useRouter();
    const { data: me, isPending: meLoading } = useMe();
    const [shareOpen, setShareOpen] = useState(false);
    const cardRef = useRef(null);
    const endRef = useRef(null);
    const showBar = useMobileBar(cardRef, endRef, Boolean(service));

    useEffect(() => {
        if (!service || meLoading || !me) return;
        const params = new URLSearchParams(window.location.search);
        const order = params.get('order');
        if (order == null) return;
        if (availableTiers(service).some((t) => t.key === order)) {
            // Back from sign-in with ?order=<tier>: reopen the order once from the URL (an external system).
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setTierKey(order);
            setOrderOpen(true);
        }
        params.delete('order');
        const qs = params.toString();
        window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }, [service, me, meLoading]);

    const tiers = useMemo(() => availableTiers(service), [service]);
    const images = useMemo(() => serviceImages(service, getFullMediaUrl), [service]);
    const reviews = useMemo(
        () => mergeServiceReviews(reviewsLoaded ? publicReviews : [], service?.clientReviews ?? []),
        [service, publicReviews, reviewsLoaded],
    );
    const summary = useMemo(() => ratingSummary(reviews), [reviews]);

    if (isPending) return <DetailSkeleton />;
    if (isError || !service) return <NotFound notFound={error?.status === 404 || !service} />;

    const activeTier = tiers.find((t) => t.key === tierKey) ?? tiers[0] ?? null;
    const isSaved = saved.isSaved(service.id);
    const sellerName = service.seller?.name || 'Dr Python';
    const features = Array.isArray(service.features) ? service.features.filter(Boolean) : [];
    const roadmap = Array.isArray(service.roadmap) ? service.roadmap.filter((r) => r?.title) : [];
    const faqs = Array.isArray(service.faqs) ? service.faqs.filter((f) => f?.q && f?.a) : [];
    const body = service.longDescription || service.aboutService || service.description || '';
    const lede = service.longDescription || service.aboutService ? service.description : '';

    // Only the sections with real content render; tones alternate so the same band never repeats.
    const sections = [
        body || features.length
            ? {
                  id: 'about',
                  label: 'About',
                  title: 'What this service covers',
                  content: (
                      <div className="mt-12 grid gap-12 lg:grid-cols-12">
                          {body ? (
                              <Markdown className="lg:col-span-7" pageTitle={service.title}>
                                  {body}
                              </Markdown>
                          ) : null}
                          {features.length ? (
                              <div className={cn(body ? 'lg:col-span-5' : 'lg:col-span-12')}>
                                  <h3 className="text-sm font-medium text-brand-ink">Included in every package</h3>
                                  <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
                                      {features.map((f) => (
                                          <li key={f} className="flex gap-3 p-4 leading-relaxed">
                                              <Check className="mt-1 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                                              {f}
                                          </li>
                                      ))}
                                  </ul>
                              </div>
                          ) : null}
                      </div>
                  ),
              }
            : null,
        roadmap.length
            ? {
                  id: 'process',
                  label: 'Process',
                  title: 'How the work runs',
                  content: (
                      <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                          {roadmap.map((r, i) => (
                              <Reveal as="li" key={`${r.title}-${i}`} delay={i * 0.05} className="rounded-2xl border border-border bg-card p-6">
                                  <span className="font-mono text-4xl font-medium text-brand-ink/25" aria-hidden="true">
                                      {String(r.step ?? i + 1).padStart(2, '0')}
                                  </span>
                                  <h3 className="mt-6 text-lg font-semibold tracking-tight">
                                      <span className="sr-only">Step {i + 1}: </span>
                                      {r.title}
                                  </h3>
                                  {r.desc ? <p className="mt-2 leading-relaxed text-muted-foreground">{r.desc}</p> : null}
                              </Reveal>
                          ))}
                      </ol>
                  ),
              }
            : null,
        tiers.length > 1
            ? {
                  id: 'compare',
                  label: 'Packages',
                  title: 'Compare packages',
                  lede: 'Same service, different scope. Pick a package above or here, then continue to order.',
                  content: (
                      <div className="mt-12 space-y-6">
                          <ServiceCompare tiers={tiers} activeKey={activeTier?.key} />
                          <div className="flex flex-wrap gap-3">
                              {tiers.map((t) => (
                                  <Button
                                      key={t.key}
                                      variant={t.key === activeTier?.key ? 'default' : 'outline'}
                                      className="h-11 capitalize"
                                      onClick={() => startOrder(t.key)}
                                  >
                                      Order {t.key} · {formatPrice(t.price)}
                                  </Button>
                              ))}
                          </div>
                      </div>
                  ),
              }
            : null,
        reviews.length
            ? {
                  id: 'reviews',
                  label: 'Reviews',
                  title: 'What clients said',
                  lede: 'Reviews from clients who ordered this service or a project built on it.',
                  content: (
                      <div className="mt-12">
                          <ServiceReviews reviews={reviews} />
                      </div>
                  ),
              }
            : null,
        faqs.length
            ? {
                  id: 'faq',
                  label: 'FAQ',
                  title: 'Questions about this service',
                  content: (
                      <Accordion type="single" collapsible className="mt-10 max-w-3xl">
                          {faqs.map((f, i) => (
                              <AccordionItem key={f.q} value={`faq-${i}`}>
                                  <AccordionTrigger className="py-6 text-base font-semibold text-foreground hover:no-underline md:text-lg">
                                      {f.q}
                                  </AccordionTrigger>
                                  <AccordionContent className="max-w-prose text-base leading-relaxed text-muted-foreground">
                                      {f.a}
                                  </AccordionContent>
                              </AccordionItem>
                          ))}
                      </Accordion>
                  ),
              }
            : null,
    ].filter(Boolean);

    // Ordering needs an account: a visitor signs in first and comes back with ?order=<tier>,
    // which reopens the payment step for the same package.
    const startOrder = (key = activeTier?.key) => {
        if (key) setTierKey(key);
        if (!me) {
            router.push(loginHref(`${serviceHref(service)}?order=${encodeURIComponent(key ?? '')}`));
            return;
        }
        setOrderOpen(true);
    };
    const openOrder = () => startOrder();

    return (
        <PublicPage>
            <Section containerClassName="pt-28 pb-16 md:pt-36 md:pb-20">
                <Link
                    href="/services"
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    All services
                </Link>

                <div className="mt-4 flex flex-wrap gap-2">
                    {service.category ? <Badge variant="secondary">{service.category}</Badge> : null}
                    {service.isNew ? <Badge variant="outline">New</Badge> : null}
                </div>
                <h1 className="mt-4 max-w-4xl font-display text-4xl font-semibold leading-[1.1] tracking-tight text-balance md:text-6xl">
                    {service.title}
                </h1>
                {lede ? <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">{lede}</p> : null}

                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
                    <SellerByline
                        name={sellerName}
                        avatar={service.seller?.avatar}
                        slug={service.seller?.slug}
                        className="min-h-11"
                        nameClassName="font-medium text-foreground"
                    />
                    {/* Signed-in members write to the seller; visitors keep the order and Contact flows. */}
                    <MessageSellerButton
                        sellerRef={service.seller?.seller_profile_id}
                        label="Message seller"
                        variant="outline"
                        size="sm"
                        className="min-h-11 gap-2"
                    />
                    {summary.average != null ? (
                        <a href="#reviews" className="flex min-h-11 items-center gap-1.5 rounded-sm text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <Star className="size-4 fill-current text-brand-ink" aria-hidden="true" />
                            <span className="font-semibold">{summary.average.toFixed(1)}</span>
                            <span className="text-muted-foreground">
                                ({summary.count} review{summary.count === 1 ? '' : 's'})
                            </span>
                        </a>
                    ) : (
                        <span className="text-muted-foreground">No reviews yet</span>
                    )}
                    {Number(service.views) > 0 ? (
                        <span className="flex items-center gap-1.5 font-mono text-muted-foreground">
                            <Eye className="size-4" aria-hidden="true" />
                            {Number(service.views).toLocaleString('en-US')} views
                        </span>
                    ) : null}
                    <span className="flex gap-2 sm:ml-auto">
                        <Button
                            variant="outline"
                            className="h-11 gap-2 bg-card"
                            onClick={() => saved.toggle(service.id)}
                            aria-pressed={isSaved}
                        >
                            <Heart className={cn('size-4', isSaved && 'fill-current text-brand-ink')} aria-hidden="true" />
                            {isSaved ? 'Saved' : 'Save'}
                        </Button>
                        <Button variant="outline" className="h-11 gap-2 bg-card" onClick={() => setShareOpen(true)}>
                            <Share2 className="size-4" aria-hidden="true" />
                            Share
                        </Button>
                    </span>
                </div>

                <div className="mt-10 grid items-start gap-8 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                        <ServiceGallery images={images} title={service.title} />
                    </div>
                    <div className="lg:sticky lg:top-28 lg:col-span-5">
                        <ServicePricingCard
                            ref={cardRef}
                            tiers={tiers}
                            activeKey={activeTier?.key}
                            onTierChange={setTierKey}
                            onOrder={openOrder}
                            sellerRef={service.seller?.seller_profile_id}
                        />
                    </div>
                </div>
            </Section>

            {sections.map((s, i) => (
                <Section key={s.id} id={s.id} tone={i % 2 === 0 ? 'muted' : 'paper'}>
                    <SectionHeading label={s.label} title={s.title}>
                        {s.lede}
                    </SectionHeading>
                    {s.content}
                </Section>
            ))}

            <section className="px-4 pb-20 sm:px-6 md:pb-28 lg:px-8">
                {/* Teal closing card, same pattern as the home page CTA. Paper above it keeps the rhythm. */}
                <div
                    ref={endRef}
                    className={cn(
                        'theme-teal mx-auto max-w-7xl rounded-3xl bg-background px-6 py-14 text-foreground sm:px-12 md:py-16',
                        sections.length % 2 === 1 && 'mt-20 md:mt-28',
                    )}
                >
                    <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
                        <div className="lg:col-span-8">
                            <h2 className="font-display text-3xl font-semibold leading-[1.15] tracking-tight text-balance md:text-5xl">
                                Need a different scope?
                            </h2>
                            <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">
                                If none of the packages fits, describe the job and we&apos;ll send a fixed quote.
                            </p>
                        </div>
                        <div className="lg:col-span-4 lg:text-right">
                            <Button asChild size="lg" className="h-12 gap-2 px-6 text-base">
                                <Link href="/start-project">
                                    Start a custom project
                                    <ArrowUpRight className="size-4" aria-hidden="true" />
                                </Link>
                            </Button>
                        </div>
                    </div>
                </div>
            </section>

            {/* Mobile order bar. pr-20 keeps the button clear of the site chat bubble (fixed, bottom-right). */}
            {activeTier ? (
                <div
                    className={cn(
                        'fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card py-3 pr-20 pl-4 shadow-[0_-4px_16px_rgba(11,19,36,0.06)] lg:hidden',
                        !showBar && 'hidden',
                    )}
                >
                    <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
                        <div className="min-w-0">
                            <p className="truncate text-sm capitalize text-muted-foreground">{activeTier.key} package</p>
                            <p className="font-mono text-xl font-semibold text-foreground">{formatPrice(activeTier.price)}</p>
                        </div>
                        <Button className="h-11 gap-2" onClick={openOrder}>
                            Continue
                            <ArrowRight className="size-4" aria-hidden="true" />
                        </Button>
                    </div>
                </div>
            ) : null}

            <OrderDialog open={orderOpen} onOpenChange={setOrderOpen} service={service} tier={activeTier} />
            <ShareModal
                isOpen={shareOpen}
                onClose={() => setShareOpen(false)}
                title={service.title}
                description={service.description}
                url={typeof window !== 'undefined' ? window.location.href : ''}
                category={service.category}
                image={images[0]}
            />
        </PublicPage>
    );
}
