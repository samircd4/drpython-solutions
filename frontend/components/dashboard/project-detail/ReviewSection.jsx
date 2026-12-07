'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Expand, Loader2, Send, Star } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useClientProjectReview, useSubmitClientReview } from '@/hooks/useProjectDetail';
import { CLIENT_REVIEW_CRITERIA, clientReviewSchema } from '@/lib/schemas/review';
import StarRating, { Stars } from './StarRating';

function SubmittedReview({ review }) {
    return (
        <div className="space-y-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-foreground">
                <CheckCircle2 className="size-4 text-primary" aria-hidden />
                Thanks for your review
                <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
                    <Star className="size-4 fill-primary text-primary" aria-hidden />
                    {review.average_rating ?? '—'} / 5
                </span>
            </p>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {CLIENT_REVIEW_CRITERIA.map((c) => (
                    <div key={c.name} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 sm:flex-col sm:items-start">
                        <dt className="text-xs text-muted-foreground">{c.label}</dt>
                        <dd>
                            <Stars value={review[c.name]} />
                        </dd>
                    </div>
                ))}
            </dl>
            {review.comment && <p className="text-muted-foreground">“{review.comment}”</p>}
        </div>
    );
}

function DeliverablePreview({ src, title }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="group relative block w-full cursor-pointer overflow-hidden rounded-md border border-border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                aria-label="Show the deliverable image full size"
            >
                {/* eslint-disable-next-line @next/next/no-img-element -- media from the API host */}
                <img src={src} alt={`Deliverable for ${title}`} className="aspect-video w-full object-cover" />
                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-background/80 px-2 py-1 text-xs text-foreground">
                    <Expand className="size-3.5" aria-hidden />
                    View
                </span>
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>Deliverable</DialogTitle>
                        <DialogDescription>The finished work for {title}.</DialogDescription>
                    </DialogHeader>
                    {/* eslint-disable-next-line @next/next/no-img-element -- media from the API host */}
                    <img src={src} alt={`Deliverable for ${title}`} className="max-h-[70svh] w-full rounded-md object-contain" />
                </DialogContent>
            </Dialog>
        </>
    );
}

function ReviewForm({ projectId, projectTitle, image }) {
    const submit = useSubmitClientReview(projectId);
    const form = useForm({
        resolver: zodResolver(clientReviewSchema),
        defaultValues: { rating_communication: 0, rating_quality: 0, rating_timeliness: 0, comment: '', accept_portfolio_image: true },
    });

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit((values) => submit.mutate(values))} className="space-y-5" noValidate>
                {image && (
                    <div className="space-y-3">
                        <DeliverablePreview src={image} title={projectTitle} />
                        <FormField
                            control={form.control}
                            name="accept_portfolio_image"
                            render={({ field }) => (
                                <FormItem className="flex items-start gap-2">
                                    <FormControl>
                                        <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(Boolean(v))} className="mt-0.5" />
                                    </FormControl>
                                    <FormLabel className="font-normal leading-snug text-muted-foreground">
                                        Show this image in the public portfolio
                                    </FormLabel>
                                </FormItem>
                            )}
                        />
                    </div>
                )}

                <div className="space-y-4">
                    {CLIENT_REVIEW_CRITERIA.map((c) => (
                        <FormField
                            key={c.name}
                            control={form.control}
                            name={c.name}
                            render={({ field }) => (
                                <FormItem className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <FormLabel>{c.label}</FormLabel>
                                        <FormDescription className="text-xs">{c.hint}</FormDescription>
                                    </div>
                                    <FormControl>
                                        <StarRating value={field.value} onChange={field.onChange} label={c.label} disabled={submit.isPending} />
                                    </FormControl>
                                    <FormMessage className="w-full" />
                                </FormItem>
                            )}
                        />
                    ))}
                </div>

                <FormField
                    control={form.control}
                    name="comment"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Comment (optional)</FormLabel>
                            <FormControl>
                                <Textarea rows={4} placeholder="What went well, and what could be better?" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <div className="flex justify-end">
                    <Button type="submit" disabled={submit.isPending}>
                        {submit.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                        Send review
                    </Button>
                </div>
            </form>
        </Form>
    );
}

/**
 * The client's review of their project. Shown once the project is completed (the form) or once
 * they have reviewed it (the summary). One review per project; the server enforces both rules.
 */
export default function ReviewSection({ projectId, projectTitle, projectStatus, completionImageUrl }) {
    const completed = (projectStatus || '').toLowerCase() === 'completed';
    const { data: review, isPending, isError } = useClientProjectReview(projectId);
    const image = completionImageUrl ? getFullAvatarUrl(completionImageUrl) : '';

    if (!isPending && !isError && !review && !completed) return null;
    if (isPending && !completed) return null;

    let body;
    if (isPending) body = <Skeleton className="h-40 w-full" />;
    else if (isError) body = <p className="text-sm text-destructive">Could not load your review. Refresh to try again.</p>;
    else if (review) body = <SubmittedReview review={review} />;
    else body = <ReviewForm projectId={projectId} projectTitle={projectTitle} image={image} />;

    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">{review ? 'Your review' : 'Review this project'}</CardTitle>
                {!review && <CardDescription>Your ratings help other clients and the team. You can send one review.</CardDescription>}
            </CardHeader>
            <CardContent>{body}</CardContent>
        </Card>
    );
}
