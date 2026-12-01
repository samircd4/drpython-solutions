import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { team } from '@/lib/site-config';
import SectionHeading from '@/components/site/SectionHeading';

/** "Who you'll work with". Renders nothing until real people are added in lib/site-config.js. */
export default function HomeTeam() {
    if (!team.length) return null;

    return (
        <section id="team" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
            <SectionHeading label="Team" title="Who you'll work with">
                No account managers in between. You talk to the people writing the code.
            </SectionHeading>

            <ul className="mt-12 grid gap-6 md:grid-cols-2">
                {team.map((p) => (
                    <li key={p.name} className="flex gap-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
                        {p.photo ? (
                            <Image
                                src={p.photo}
                                alt={`Photo of ${p.name}`}
                                width={112}
                                height={112}
                                className="size-24 shrink-0 rounded-xl object-cover md:size-28"
                            />
                        ) : null}
                        <div className="min-w-0">
                            <h3 className="text-lg font-semibold text-foreground">{p.name}</h3>
                            <p className="text-sm font-medium text-brand-ink">{p.role}</p>
                            <p className="mt-3 leading-relaxed text-muted-foreground">{p.bio}</p>
                            {p.links?.length ? (
                                <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
                                    {p.links.map((l) => (
                                        <li key={l.href}>
                                            <a
                                                href={l.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline"
                                            >
                                                {l.label}
                                                <ArrowUpRight className="size-3.5" aria-hidden="true" />
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            ) : null}
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}
