'use client';

import { MessageSquareQuote, Star } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/admin/PageState';
import CollapsibleCard from './CollapsibleCard';

const CLIENT_CRITERIA = [
    ['Communication', 'rating_communication'],
    ['Quality', 'rating_quality'],
    ['Timeliness', 'rating_timeliness'],
];
const SELLER_CRITERIA = [
    ['Communication', 'rating_communication'],
    ['Clear brief', 'rating_requirements'],
    ['Payment', 'rating_payment'],
];

function ReviewBody({ review, criteria, footer }) {
    return (
        <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
                <Star className="size-4 fill-primary text-primary" aria-hidden />
                <span className="font-semibold tabular-nums text-foreground">{review.average_rating ?? '—'} / 5</span>
                {review.created_at && (
                    <span className="ml-auto text-xs text-muted-foreground">{new Date(review.created_at).toLocaleDateString()}</span>
                )}
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center">
                {criteria.map(([label, key]) => (
                    <div key={key} className="min-w-0 rounded-md border border-border px-1 py-1.5">
                        <dd className="font-semibold tabular-nums text-foreground">{review[key]}</dd>
                        <dt className="truncate text-xs text-muted-foreground">{label}</dt>
                    </div>
                ))}
            </dl>
            {review.comment ? (
                <p className="text-muted-foreground">“{review.comment}”</p>
            ) : (
                <p className="text-xs text-muted-foreground">No comment.</p>
            )}
            {footer}
        </div>
    );
}

/** Both sides' reviews: the client's of the project, then the seller's of the client. */
export default function ProjectReviewsCard({ project }) {
    const client = project.client_review;
    const seller = project.seller_review;
    const completed = project.status === 'completed';

    return (
        <CollapsibleCard title="Reviews">
            <Tabs defaultValue="client" className="gap-4">
                <TabsList>
                    <TabsTrigger value="client">Client review</TabsTrigger>
                    <TabsTrigger value="seller">Seller review</TabsTrigger>
                </TabsList>
                <TabsContent value="client">
                    {client ? (
                        <ReviewBody
                            review={client}
                            criteria={CLIENT_CRITERIA}
                            footer={
                                <p className="text-xs text-muted-foreground">
                                    Portfolio use: {client.accept_portfolio_image ? 'allowed' : 'not allowed'}
                                </p>
                            }
                        />
                    ) : (
                        <EmptyState
                            icon={MessageSquareQuote}
                            title="No client review yet"
                            description={completed ? 'The client can review this project now.' : 'The client can review once the project is completed.'}
                            className="rounded-md border border-dashed border-border py-6"
                        />
                    )}
                </TabsContent>
                <TabsContent value="seller">
                    {seller ? (
                        <ReviewBody
                            review={seller}
                            criteria={SELLER_CRITERIA}
                            footer={seller.seller_name && <p className="text-xs text-muted-foreground">By {seller.seller_name}</p>}
                        />
                    ) : (
                        <EmptyState
                            icon={MessageSquareQuote}
                            title="No seller review yet"
                            description={
                                client
                                    ? 'The assigned seller can review the client now.'
                                    : 'The assigned seller can review the client after the client has reviewed the project.'
                            }
                            className="rounded-md border border-dashed border-border py-6"
                        />
                    )}
                </TabsContent>
            </Tabs>
        </CollapsibleCard>
    );
}
