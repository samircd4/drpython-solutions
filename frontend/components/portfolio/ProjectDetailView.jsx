'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Code2, Globe, Share2 } from 'lucide-react';
import { getFullMediaUrl } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import Markdown from '@/components/content/Markdown';
import PublicPage from '@/components/site/PublicPage';
import Reveal from '@/components/site/Reveal';
import Section from '@/components/site/Section';
import SectionHeading from '@/components/site/SectionHeading';
import ShareModal from '@/components/ShareModal';
import NextStep from '@/components/public/NextStep';
import ImageGallery from '@/components/content/ImageGallery';
import ProjectCard from './ProjectCard';
import SellerByline from '@/components/sellers/SellerByline';
import { contentImages } from '@/lib/content-images';
import { usePublicPortfolio, usePublicPortfolioItem } from '@/hooks/usePublicPortfolio';
import {
    categoryLabel,
    monthYear,
    projectCover,
    projectTags,
    similarProjectHref,
} from '@/lib/portfolio-utils';

const MORE_COUNT = 2;

function DetailSkeleton() {
    return (
        <PublicPage>
            <Section containerClassName="pt-32 md:pt-40" aria-busy="true" aria-label="Loading project">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="mt-6 h-12 w-full max-w-3xl" />
                <Skeleton className="mt-3 h-6 w-2/3 max-w-xl" />
                <Skeleton className="mt-10 aspect-[16/8] w-full rounded-2xl" />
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
                        {notFound ? 'This case study isn’t available' : 'This case study couldn’t load'}
                    </h1>
                    <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                        {notFound
                            ? 'It may have been renamed or unpublished. The rest of our work is one click away.'
                            : 'Check your connection and reload the page.'}
                    </p>
                    <Button asChild className="mt-8 h-11 gap-2">
                        <Link href="/portfolio">
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            All projects
                        </Link>
                    </Button>
                </div>
            </Section>
        </PublicPage>
    );
}

function Cover({ src, title }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) return null;
    return (
        <div className="relative mt-12 aspect-[16/9] overflow-hidden rounded-2xl border border-border bg-muted md:aspect-[16/8]">
            <Image
                src={src}
                alt={`${title}, cover image`}
                fill
                unoptimized
                priority
                sizes="(min-width: 1280px) 1216px, 100vw"
                className="object-cover"
                onError={() => setFailed(true)}
            />
        </div>
    );
}

export default function ProjectDetailView({ idOrSlug }) {
    const { data: project, isPending, isError, error } = usePublicPortfolioItem(idOrSlug);
    const { data: all = [] } = usePublicPortfolio();
    const [shareOpen, setShareOpen] = useState(false);

    const more = useMemo(
        () => (project ? all.filter((p) => p.id !== project.id).slice(0, MORE_COUNT) : []),
        [all, project],
    );

    if (isPending) return <DetailSkeleton />;
    if (isError || !project) return <NotFound notFound={error?.status === 404 || !project} />;

    const tags = projectTags(project);
    const cover = projectCover(project, getFullMediaUrl);
    const images = contentImages(project, getFullMediaUrl);
    const published = monthYear(project.created_at);
    const facts = [
        project.client_name && { label: 'Client', value: project.client_name },
        published && { label: 'Published', value: published },
        project.impact_metric && { label: 'Result', value: project.impact_metric, mono: true },
    ].filter(Boolean);

    // Only sections with real content render; tones alternate so the same band never repeats.
    const sections = [
        project.challenge || project.solution || tags.length
            ? {
                  id: 'overview',
                  label: 'Overview',
                  title: 'Problem, build and stack',
                  content: (
                      <div className="mt-12 grid gap-6 lg:grid-cols-3">
                          {[
                              project.challenge && { title: 'The problem', body: project.challenge },
                              project.solution && { title: 'What we built', body: project.solution },
                          ]
                              .filter(Boolean)
                              .map((c, i) => (
                                  <Reveal key={c.title} delay={i * 0.05} className="rounded-2xl border border-border bg-card p-6">
                                      <h3 className="text-lg font-semibold tracking-tight">{c.title}</h3>
                                      <p className="mt-3 leading-relaxed text-muted-foreground">{c.body}</p>
                                  </Reveal>
                              ))}
                          {tags.length ? (
                              <Reveal delay={0.1} className="rounded-2xl border border-border bg-card p-6">
                                  <h3 className="text-lg font-semibold tracking-tight">Stack</h3>
                                  <ul className="mt-4 flex flex-wrap gap-2">
                                      {tags.map((t) => (
                                          <li key={t}>
                                              <Badge variant="secondary" className="font-mono font-normal">
                                                  {t}
                                              </Badge>
                                          </li>
                                      ))}
                                  </ul>
                              </Reveal>
                          ) : null}
                      </div>
                  ),
              }
            : null,
        project.content_markdown
            ? {
                  id: 'case-study',
                  label: 'Case study',
                  title: 'How it was built',
                  content: <Markdown className="mt-12" pageTitle={project.title}>
                          {project.content_markdown}
                      </Markdown>,
              }
            : null,
        more.length
            ? {
                  id: 'more',
                  label: 'More work',
                  title: 'Other projects',
                  content: (
                      <ul className="mt-12 grid gap-6 md:grid-cols-2">
                          {more.map((p, i) => (
                              <Reveal as="li" key={p.id ?? p.slug} delay={i * 0.05} className="flex">
                                  <ProjectCard project={p} />
                              </Reveal>
                          ))}
                      </ul>
                  ),
              }
            : null,
    ].filter(Boolean);

    const toneAt = (i) => (i % 2 === 0 ? 'muted' : 'paper');
    const ctaTone = sections.length ? (toneAt(sections.length - 1) === 'muted' ? 'paper' : 'muted') : 'muted';

    return (
        <PublicPage>
            <Section containerClassName="pt-28 pb-16 md:pt-36 md:pb-20">
                <Link
                    href="/portfolio"
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-brand-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    All projects
                </Link>

                <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-8">
                        {project.category ? (
                            <p className="text-sm font-medium text-brand-ink">{categoryLabel(project.category)}</p>
                        ) : null}
                        <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-balance md:text-6xl">
                            {project.title}
                        </h1>
                        {project.description ? (
                            <p className="mt-5 max-w-prose text-lg leading-relaxed text-muted-foreground">{project.description}</p>
                        ) : null}
                        {project.author_seller_slug ? (
                            <p className="mt-6 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                Built by{' '}
                                <SellerByline
                                    name={project.author_full_name || 'this seller'}
                                    avatar={project.author_avatar_url}
                                    slug={project.author_seller_slug}
                                    className="min-h-11"
                                    nameClassName="font-medium text-foreground"
                                />
                            </p>
                        ) : null}
                    </div>

                    {facts.length ? (
                        <dl className="grid gap-4 border-l-2 border-brand-ink pl-5 lg:col-span-4">
                            {facts.map((f) => (
                                <div key={f.label}>
                                    <dt className="text-sm text-muted-foreground">{f.label}</dt>
                                    <dd className={f.mono ? 'font-mono font-medium text-foreground' : 'font-medium text-foreground'}>
                                        {f.value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    ) : null}
                </div>

                <div className="mt-8 flex flex-wrap gap-3">
                    <Button asChild className="h-11 gap-2 hover:shadow-glow-teal">
                        <Link href={similarProjectHref(project)}>
                            Ask for something similar
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                        </Link>
                    </Button>
                    {project.live_url ? (
                        <Button asChild variant="outline" className="h-11 gap-2 bg-card">
                            <a href={project.live_url} target="_blank" rel="noopener noreferrer">
                                <Globe className="size-4" aria-hidden="true" />
                                Live site
                                <span className="sr-only"> (opens in a new tab)</span>
                            </a>
                        </Button>
                    ) : null}
                    {project.github_url ? (
                        <Button asChild variant="outline" className="h-11 gap-2 bg-card">
                            <a href={project.github_url} target="_blank" rel="noopener noreferrer">
                                <Code2 className="size-4" aria-hidden="true" />
                                Source code
                                <span className="sr-only"> (opens in a new tab)</span>
                            </a>
                        </Button>
                    ) : null}
                    <Button variant="outline" className="h-11 gap-2 bg-card" onClick={() => setShareOpen(true)}>
                        <Share2 className="size-4" aria-hidden="true" />
                        Share
                    </Button>
                </div>

                {images.length > 1 ? (
                    <div className="mt-12">
                        <ImageGallery images={images} title={project.title} aspect="aspect-[16/9] md:aspect-[16/8]" />
                    </div>
                ) : (
                    <Cover src={cover} title={project.title} />
                )}
            </Section>

            {sections.map((s, i) => (
                <Section key={s.id} id={s.id} tone={toneAt(i)}>
                    <SectionHeading label={s.label} title={s.title} />
                    {s.content}
                </Section>
            ))}

            <NextStep
                tone={ctaTone}
                title="Want something like this?"
                primary={{ href: similarProjectHref(project), label: 'Start a similar project' }}
                secondary={{ href: '/portfolio', label: 'All projects' }}
            >
                Tell us what you need. You&apos;ll get questions or a first scope and a fixed price.
            </NextStep>

            <ShareModal
                isOpen={shareOpen}
                onClose={() => setShareOpen(false)}
                title={project.title}
                description={project.description}
                url={typeof window !== 'undefined' ? window.location.href : ''}
                category={categoryLabel(project.category)}
                image={cover || undefined}
            />
        </PublicPage>
    );
}
