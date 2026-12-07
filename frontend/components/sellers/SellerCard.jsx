import Link from 'next/link';
import { Briefcase, Package, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import SellerAvatar from './SellerAvatar';
import { sellerHref, sellerRating } from '@/lib/seller-utils';

const SKILLS_SHOWN = 4;

/** Directory card. The whole card is one link (stretched over the name). */
export default function SellerCard({ seller, headingLevel: Heading = 'h3' }) {
    const rating = sellerRating(seller);
    const reviews = Number(seller.reviews_count ?? 0);
    const completed = Number(seller.completed_projects ?? 0);
    const services = Number(seller.services_count ?? 0);
    const skills = Array.isArray(seller.skills) ? seller.skills : [];

    return (
        <article className="group relative flex h-full cursor-pointer flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40 focus-within:border-primary/40">
            <div className="flex items-start gap-4">
                <SellerAvatar
                    name={seller.name}
                    src={seller.avatar_url}
                    className="size-14"
                    fallbackClassName="text-base"
                />
                <div className="min-w-0 flex-1">
                    <Heading className="text-lg font-semibold leading-snug tracking-tight text-foreground">
                        <Link
                            href={sellerHref(seller.slug)}
                            className="line-clamp-1 rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                        >
                            {seller.name}
                        </Link>
                    </Heading>
                    {/* Level and rating share one line under the name. */}
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        {seller.seller_level ? (
                            <span className="font-mono text-muted-foreground">{seller.seller_level}</span>
                        ) : null}
                        {seller.seller_level ? (
                            <span aria-hidden="true" className="text-muted-foreground">
                                ·
                            </span>
                        ) : null}
                        {rating ? (
                            <span className="flex items-center gap-1">
                                <Star className="size-3.5 fill-current text-brand-ink" aria-hidden="true" />
                                <span className="font-semibold text-foreground">{rating}</span>
                                <span className="text-muted-foreground">
                                    ({reviews}
                                    <span className="sr-only"> review{reviews === 1 ? '' : 's'}</span>)
                                </span>
                            </span>
                        ) : (
                            <span className="text-muted-foreground">New seller</span>
                        )}
                    </p>
                </div>
            </div>

            {seller.title_headline ? (
                <p className="mt-4 line-clamp-2 leading-relaxed text-foreground">{seller.title_headline}</p>
            ) : null}

            {skills.length ? (
                <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Skills">
                    {skills.slice(0, SKILLS_SHOWN).map((s) => (
                        <li key={s}>
                            <Badge variant="secondary" className="font-normal">
                                {s}
                            </Badge>
                        </li>
                    ))}
                    {skills.length > SKILLS_SHOWN ? (
                        <li className="self-center font-mono text-xs text-muted-foreground">
                            +{skills.length - SKILLS_SHOWN}
                        </li>
                    ) : null}
                </ul>
            ) : null}

            <div className="mt-auto pt-6">
                <dl className="flex items-center gap-x-5 border-t border-border pt-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                        <dt className="sr-only">Completed projects</dt>
                        <Briefcase className="size-4" aria-hidden="true" />
                        <dd>
                            <span className="font-mono text-foreground">{completed}</span> completed
                        </dd>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <dt className="sr-only">Services</dt>
                        <Package className="size-4" aria-hidden="true" />
                        <dd>
                            <span className="font-mono text-foreground">{services}</span> service
                            {services === 1 ? '' : 's'}
                        </dd>
                    </div>
                </dl>
            </div>
        </article>
    );
}
