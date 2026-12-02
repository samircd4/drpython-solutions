'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Lock, Send, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useSellerProjectReview, useSubmitSellerReview } from '@/hooks/useSellerProjectReview';
import { SELLER_REVIEW_CRITERIA, sellerReviewSchema } from '@/lib/schemas/review';
import { cn } from '@/lib/utils';

const SCORES = [1, 2, 3, 4, 5];

/** 1–5 as a row of star radios: arrow keys move, the stars up to the choice are filled. */
function StarRating({ value, onChange, label }) {
    return (
        <RadioGroup value={value ? String(value) : ''} onValueChange={(v) => onChange(Number(v))} className="flex gap-1" aria-label={label}>
            {SCORES.map((n) => (
                <label key={n} className="cursor-pointer rounded-sm p-0.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                    <RadioGroupItem value={String(n)} className="sr-only" aria-label={`${n} of 5`} />
                    <Star className={cn('size-5 transition-colors', value >= n ? 'fill-primary text-primary' : 'text-muted-foreground')} aria-hidden />
                </label>
            ))}
        </RadioGroup>
    );
}

function SubmittedReview({ review }) {
    return (
        <div className="space-y-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-foreground">
                <Star className="size-4 fill-primary text-primary" aria-hidden />
                {review.average_rating} / 5
            </p>
            <dl className="grid grid-cols-3 gap-2 text-center">
                {SELLER_REVIEW_CRITERIA.map((c) => (
                    <div key={c.name} className="rounded-md border border-border py-1.5">
                        <dd className="font-semibold tabular-nums text-foreground">{review[c.name]}</dd>
                        <dt className="text-xs text-muted-foreground">{c.label}</dt>
                    </div>
                ))}
            </dl>
            {review.comment && <p className="text-muted-foreground">“{review.comment}”</p>}
        </div>
    );
}

/**
 * The assigned seller's review of the client. Locked until the project is completed and the
 * client has reviewed it; one review per project (the server enforces both).
 */
export default function SellerReviewSection({ projectId, projectStatus }) {
    const completed = (projectStatus || '').toLowerCase() === 'completed';
    const { data, isPending, isError } = useSellerProjectReview(projectId, { enabled: completed });
    const submit = useSubmitSellerReview(projectId);
    const form = useForm({
        resolver: zodResolver(sellerReviewSchema),
        defaultValues: { rating_communication: 0, rating_requirements: 0, rating_payment: 0, comment: '' },
    });

    if (!completed) return null;

    let body;
    if (isPending) {
        body = <Skeleton className="h-32 w-full" />;
    } else if (isError) {
        body = <p className="text-sm text-destructive">Could not load the review. Refresh to try again.</p>;
    } else if (data?.review) {
        body = <SubmittedReview review={data.review} />;
    } else if (!data?.client_reviewed) {
        body = (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Lock className="size-4" aria-hidden />
                You can review the client once they have reviewed this project.
            </p>
        );
    } else {
        body = (
            <Form {...form}>
                <form onSubmit={form.handleSubmit((values) => submit.mutate(values))} className="space-y-4" noValidate>
                    {SELLER_REVIEW_CRITERIA.map((c) => (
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
                                        <StarRating value={field.value} onChange={field.onChange} label={c.label} />
                                    </FormControl>
                                    <FormMessage className="w-full" />
                                </FormItem>
                            )}
                        />
                    ))}
                    <FormField
                        control={form.control}
                        name="comment"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Comment (optional)</FormLabel>
                                <FormControl>
                                    <Textarea rows={3} placeholder="How was it working with this client?" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <div className="flex justify-end">
                        <Button type="submit" size="sm" disabled={submit.isPending}>
                            {submit.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                            Send review
                        </Button>
                    </div>
                </form>
            </Form>
        );
    }

    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Review the client</CardTitle>
                <CardDescription>Staff see your review. You can send it once.</CardDescription>
            </CardHeader>
            <CardContent>{body}</CardContent>
        </Card>
    );
}
