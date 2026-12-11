'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { getFullMediaUrl } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import PublicPage from '@/components/site/PublicPage';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import ShareModal from '@/components/ShareModal';
import ServiceCard from '@/components/marketplace/ServiceCard';
import ProjectCard from '@/components/portfolio/ProjectCard';
import PostCard from '@/components/blog/PostCard';
import SellerAvatar from './SellerAvatar';
import SellerContactDialog from './SellerContactDialog';
import MessageSellerButton from '@/components/chat/MessageSellerButton';
import SellerReviews from './SellerReviews';
import { useNow } from '@/hooks/useNow';
import { usePublicSeller } from '@/hooks/usePublicSellers';
import { usePublicServices, useSavedServices } from '@/hooks/usePublicServices';
import { usePublicPortfolio } from '@/hooks/usePublicPortfolio';
import { usePublicBlogPosts } from '@/hooks/usePublicBlog';
import { serviceHref, serviceImages } from '@/lib/service-utils';
import { languageLabels, localTime, memberSince, sellerRating, timezoneCity } from '@/lib/seller-utils';

const noopSubscribe = () => () => {};

/** The seller's local clock. Rendered only after mount: the server's time and zone would mismatch. */
function LocalTime({ timezone }) {
    const now = useNow();
    const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
    const time = mounted ? localTime(timezone, now) : '';
    if (!time) return <span className="text-muted-foreground">—</span>;
    return (
        <>
            {time}
            <span className="ml-1.5 font-sans text-sm font-normal text-muted-foreground">{timezoneCity(timezone)}</span>
        </>
    );
}

function ProfileSkeleton() {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 md:pt-40" aria-busy="true" aria-label="Loading profile">
                <div className="flex items-center gap-5">
                    <Skeleton className="size-20 rounded-full" />
                    <div className="space-y-3">
                        <Skeleton className="h-10 w-64" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                </div>
                <Skeleton className="mt-8 h-6 w-full max-w-2xl" />
                <Skeleton className="mt-3 h-6 w-2/3 max-w-xl" />
            </Section>
        </PublicPage>
    );
}

function Unavailable({ notFound, onRetry }) {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 md:pt-40">
                <div className="max-w-xl">
                    <p className="font-mono text-sm text-brand-ink">{notFound ? '404' : 'Error'}</p>
                    <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight md:text-5xl">
                        {notFound ? 'This profile isn’t available' : 'This profile couldn’t load'}
                    </h1>
                    <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                        {notFound
                            ? 'The seller may have changed their address or made the profile private.'
                            : 'Check your connection and try again.'}
                    </p>
                    <div className="mt-8 flex flex-wrap gap-3">
                        {notFound ? null : (
                            <Button className="h-11" onClick={onRetry}>
                                Try again
                            </Button>
                        )}
                        <Button asChild variant={notFound ? 'default' : 'outline'} className="h-11 gap-2">
                            <Link href="/sellers">
                                <ArrowLeft className="size-4" aria-hidden="true" />
                                All sellers
                            </Link>
                        </Button>
                    </div>
                </div>
            </Section>
        </PublicPage>
    );
}

/** A grid of cards under a SectionHeading; the caller renders it only when there are items. */
function CardGrid({ items, render, columns = 'sm:grid-cols-2 xl:grid-cols-3' }) {
    return (
        <ul className={`mt-10 grid gap-6 ${columns}`}>
            {items.map((item, i) => (
                <Reveal as="li" key={item.id ?? item.slug ?? i} delay={Math.min(i, 6) * 0.05}>
                    {render(item, i)}
                </Reveal>
            ))}
        </ul>
    );
}

/** /sellers/<slug>: header with stats and contact, then about, services, portfolio, reviews and blog. */
export default function SellerProfileView({ slug, initialSeller }) {
    const { data: seller, isPending, isError, error, refetch } = usePublicSeller(slug, initialSeller);
    const { data: services = [] } = usePublicServices({ seller: slug });
    const { data: projects = [] } = usePublicPortfolio({ seller: slug });
    const { data: posts = [] } = usePublicBlogPosts({ seller: slug });
    const saved = useSavedServices({ syncFromServer: true });
    const [sharing, setSharing] = useState(null);

    if (isPending) return <ProfileSkeleton />;
    if (isError || !seller) return <Unavailable notFound={error?.status === 404} onRetry={() => refetch()} />;

    const name = seller.name;
    const rating = sellerRating(seller);
    const reviewsCount = Number(seller.reviews_count ?? 0);
    const skills = Array.isArray(seller.skills) ? seller.skills : [];
    const languages = languageLabels(seller.languages);
    const since = memberSince(seller.joined_at);

    const facts = [
        {
            label: 'Rating',
            value: rating ? (
                <a
                    href="#reviews"
                    className="cursor-pointer rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    {rating}
                    <span className="ml-1.5 font-sans text-sm font-normal text-muted-foreground">
                        {reviewsCount} review{reviewsCount === 1 ? '' : 's'}
                    </span>
                </a>
            ) : (
                <span className="font-sans">New seller</span>
            ),
        },
        {
            label: 'Services',
            value:
                Number(seller.services_count ?? services.length) > 0 ? (
                    <a
                        href="#services"
                        className="cursor-pointer rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        {Number(seller.services_count ?? services.length)}
                    </a>
                ) : (
                    0
                ),
        },
        { label: 'Completed projects', value: Number(seller.completed_projects ?? 0) },
        since ? { label: 'Member since', value: since } : null,
        seller.timezone ? { label: 'Local time', value: <LocalTime timezone={seller.timezone} /> } : null,
    ].filter(Boolean);

    // Only sections with content; tones alternate after the paper header.
    const sections = [
        seller.bio || languages.length ? 'about' : null,
        services.length ? 'services' : null,
        projects.length ? 'portfolio' : null,
        reviewsCount > 0 ? 'reviews' : null,
        posts.length ? 'blog' : null,
    ].filter(Boolean);
    const toneAt = (i) => (i % 2 === 0 ? 'muted' : 'paper');
    const tone = (key) => toneAt(sections.indexOf(key));
    const ctaTone = sections.length ? (toneAt(sections.length - 1) === 'muted' ? 'paper' : 'muted') : 'muted';
    const index = (key) => String(sections.indexOf(key) + 1).padStart(2, '0');

    return (
        <PublicPage>
            <Section containerClassName="pt-28 pb-16 md:pt-36 md:pb-20">
                <Link
                    href="/sellers"
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm text-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    All sellers
                </Link>

                <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-8">
                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                            <SellerAvatar
                                name={name}
                                src={seller.avatar_url}
                                className="size-20 md:size-24"
                                fallbackClassName="font-display text-2xl"
                            />
                            <div className="min-w-0">
                                <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-balance md:text-6xl">
                                    {name}
                                </h1>
                                {seller.seller_level ? (
                                    <Badge variant="outline" className="mt-3 font-mono font-normal">
                                        {seller.seller_level}
                                    </Badge>
                                ) : null}
                            </div>
                        </div>
                        {seller.title_headline ? (
                            <p className="mt-6 max-w-prose text-xl leading-relaxed text-foreground">{seller.title_headline}</p>
                        ) : null}
                        {skills.length ? (
                            <ul className="mt-5 flex flex-wrap gap-2" aria-label="Skills">
                                {skills.map((s) => (
                                    <li key={s}>
                                        <Badge variant="secondary" className="font-normal">
                                            {s}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                        <div className="mt-8 flex flex-wrap gap-3">
                            <MessageSellerButton
                                sellerRef={seller.slug}
                                label={`Message ${name}`}
                                size="lg"
                                className="h-12 gap-2 px-6 text-base hover:shadow-glow-teal"
                                visitorExtra={<SellerContactDialog slug={seller.slug} sellerName={name} variant="outline" triggerClassName="h-12 gap-2 bg-card px-6 text-base" />}
                            />
                        </div>
                    </div>

                    <dl className="grid gap-4 border-l-2 border-brand-ink pl-5 lg:col-span-4">
                        {facts.map((f) => (
                            <div key={f.label}>
                                <dt className="text-sm text-muted-foreground">{f.label}</dt>
                                <dd className="font-mono text-lg font-medium text-foreground">{f.value}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </Section>

            {sections.includes('about') ? (
                <Section id="about" tone={tone('about')}>
                    <div className="grid gap-10 lg:grid-cols-12">
                        <SectionHeading index={index('about')} label="About" title={`About ${name}`} className="lg:col-span-4" />
                        <div className="space-y-8 lg:col-span-8 lg:pt-10">
                            {seller.bio ? (
                                <p className="max-w-prose text-lg leading-relaxed whitespace-pre-line text-foreground">
                                    {seller.bio}
                                </p>
                            ) : null}
                            {languages.length ? (
                                <div>
                                    <h3 className="text-sm font-medium text-muted-foreground">Languages</h3>
                                    <ul className="mt-2 flex flex-wrap gap-2">
                                        {languages.map((l) => (
                                            <li key={l}>
                                                <Badge variant="outline" className="font-normal">
                                                    {l}
                                                </Badge>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ) : null}
                        </div>
                    </div>
                </Section>
            ) : null}

            {sections.includes('services') ? (
                <Section id="services" tone={tone('services')}>
                    <SectionHeading index={index('services')} label="Services" title={`Order from ${name}`}>
                        Fixed-price packages with a set delivery time. Pay through Stripe and follow the work in your
                        dashboard.
                    </SectionHeading>
                    <CardGrid
                        items={services}
                        render={(s) => (
                            <ServiceCard
                                service={s}
                                saved={saved.isSaved(s.id)}
                                onToggleSave={saved.toggle}
                                onShare={setSharing}
                            />
                        )}
                    />
                </Section>
            ) : null}

            {sections.includes('portfolio') ? (
                <Section id="portfolio" tone={tone('portfolio')}>
                    <SectionHeading index={index('portfolio')} label="Portfolio" title="Past work" />
                    <CardGrid items={projects} columns="md:grid-cols-2" render={(p) => <ProjectCard project={p} />} />
                </Section>
            ) : null}

            {sections.includes('reviews') ? (
                <Section id="reviews" tone={tone('reviews')}>
                    <div className="grid gap-10 lg:grid-cols-12">
                        <SectionHeading
                            index={index('reviews')}
                            label="Reviews"
                            title="What clients say"
                            className="lg:col-span-4"
                        >
                            {rating ? `${rating} out of 5 from ${reviewsCount} review${reviewsCount === 1 ? '' : 's'}.` : null}
                        </SectionHeading>
                        <div className="lg:col-span-8">
                            <SellerReviews slug={seller.slug} total={reviewsCount} />
                        </div>
                    </div>
                </Section>
            ) : null}

            {sections.includes('blog') ? (
                <Section id="blog" tone={tone('blog')}>
                    <SectionHeading index={index('blog')} label="Journal" title={`Written by ${name}`} />
                    <CardGrid items={posts} render={(p) => <PostCard post={p} />} />
                </Section>
            ) : null}

            <Section tone={ctaTone}>
                <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-7">
                        <h2 className="font-display text-3xl font-semibold leading-[1.15] tracking-tight text-balance md:text-5xl">
                            Have a project for {name}?
                        </h2>
                        <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">
                            Send a short brief. You&apos;ll get a reply by email, usually with questions and a fixed quote.
                        </p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
                        <MessageSellerButton
                                sellerRef={seller.slug}
                                label={`Message ${name}`}
                                size="lg"
                                className="h-12 gap-2 px-6 text-base hover:shadow-glow-teal"
                                visitorExtra={<SellerContactDialog slug={seller.slug} sellerName={name} variant="outline" triggerClassName="h-12 gap-2 bg-card px-6 text-base" />}
                            />
                        <Button asChild size="lg" variant="outline" className="h-12 gap-2 bg-card px-6 text-base">
                            <Link href="/sellers">
                                Other sellers
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </Link>
                        </Button>
                    </div>
                </div>
            </Section>

            <ShareModal
                isOpen={Boolean(sharing)}
                onClose={() => setSharing(null)}
                title={sharing?.title}
                description={sharing?.description}
                url={sharing && typeof window !== 'undefined' ? `${window.location.origin}${serviceHref(sharing)}` : ''}
                category={sharing?.category}
                image={sharing ? serviceImages(sharing, getFullMediaUrl)[0] : undefined}
            />
        </PublicPage>
    );
}
