'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, CircleCheck, EyeOff, ExternalLink, Inbox, Loader2, Mail, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import StatusBadge from '@/components/admin/StatusBadge';
import { LanguagesField, ProfileBasicsFields, SkillsField } from '@/components/seller-profile/ProfileFields';
import { useSellerLeads, useSellerProfile, useUpdateSellerProfile } from '@/hooks/useSellerProfile';
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning';
import { applyServerErrors } from '@/lib/form-errors';
import {
    SELLER_PROFILE_FIELDS,
    changedFields,
    sellerProfileDefaults,
    sellerProfileSchema,
    visibilityMessage,
} from '@/lib/schemas/seller-profile';
import { cn } from '@/lib/utils';

const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

function VisibilityStatus({ profile }) {
    const msg = visibilityMessage(profile);
    if (!msg) return null;
    if (msg.tone === 'live') {
        return (
            <Alert className="border-emerald-500/30 bg-emerald-500/10">
                <CircleCheck className="text-emerald-400" />
                <AlertTitle>{msg.title}</AlertTitle>
                <AlertDescription className="break-all font-mono text-xs">/sellers/{profile.slug}</AlertDescription>
            </Alert>
        );
    }
    return (
        <Alert variant={msg.tone === 'blocked' ? 'destructive' : 'default'}>
            {msg.tone === 'blocked' ? <CircleAlert /> : <EyeOff />}
            <AlertTitle>{msg.title}</AlertTitle>
            {msg.description && <AlertDescription>{msg.description}</AlertDescription>}
        </Alert>
    );
}

function ProfileSummary({ profile }) {
    const hasReviews = profile.reviews_count > 0;
    return (
        <div className="flex flex-wrap items-center gap-4">
            <Avatar className="size-14">
                {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt="" />}
                <AvatarFallback>{initials(profile.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-medium text-foreground">{profile.name}</p>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <Badge variant="outline">{profile.seller_level}</Badge>
                    <span className="flex items-center gap-1">
                        <Star className="size-3.5" aria-hidden />
                        {hasReviews
                            ? `${Number(profile.rating).toFixed(1)} (${profile.reviews_count} review${profile.reviews_count === 1 ? '' : 's'})`
                            : 'New seller, no reviews yet'}
                    </span>
                </div>
            </div>
            <Button asChild variant="link" className="h-auto px-0 text-sm">
                <Link href="/dashboard/settings">Change photo</Link>
            </Button>
        </div>
    );
}

function LeadsCard({ isVisible }) {
    const { data: leads, isPending, isError, error, refetch } = useSellerLeads();
    return (
        <Card className="gap-4">
            <CardHeader>
                <CardTitle className="text-base">Profile enquiries</CardTitle>
                <CardDescription>Messages sent with “Contact seller” on your public profile.</CardDescription>
            </CardHeader>
            <CardContent>
                {isPending ? (
                    <div className="space-y-3">
                        <Skeleton className="h-16" />
                        <Skeleton className="h-16" />
                    </div>
                ) : isError ? (
                    <ErrorState title="Could not load enquiries" error={error} onRetry={refetch} />
                ) : leads.length === 0 ? (
                    <EmptyState
                        icon={Inbox}
                        title="No enquiries yet"
                        description={
                            isVisible
                                ? 'When a visitor uses “Contact seller” on your profile, their message shows up here.'
                                : 'Make your profile public so visitors can find you and get in touch.'
                        }
                        className="py-6"
                    />
                ) : (
                    <ul className="divide-y divide-border rounded-md border border-border">
                        {leads.map((lead) => (
                            <li key={lead.id} className="space-y-1.5 p-3 text-sm">
                                <div className="flex items-start justify-between gap-2">
                                    <p className="min-w-0 font-medium text-foreground">{lead.title}</p>
                                    <StatusBadge status={lead.status} />
                                </div>
                                <p className="line-clamp-3 whitespace-pre-line text-muted-foreground">{lead.description}</p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                    <span>{lead.client_name}</span>
                                    <a
                                        href={`mailto:${lead.client_email}`}
                                        className="inline-flex min-w-0 items-center gap-1 break-all text-foreground underline-offset-4 hover:underline"
                                    >
                                        <Mail className="size-3 shrink-0" aria-hidden />
                                        {lead.client_email}
                                    </a>
                                    {lead.estimated_budget && <span>Budget: {lead.estimated_budget}</span>}
                                    {lead.created_at && (
                                        <time dateTime={lead.created_at}>
                                            {new Date(lead.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                                        </time>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

function ProfileEditor({ profile }) {
    const defaults = sellerProfileDefaults(profile);
    const form = useForm({ resolver: zodResolver(sellerProfileSchema), defaultValues: defaults });
    const save = useUpdateSellerProfile();
    const [error, setError] = useState('');
    const busy = save.isPending;
    const dirty = form.formState.isDirty;
    useUnsavedWarning(dirty && !busy);

    // A save elsewhere (another tab, a refetch) resets the form only when nothing is being edited.
    useEffect(() => {
        if (!form.formState.isDirty) form.reset(sellerProfileDefaults(profile));
    }, [profile, form]);

    function onSubmit(values) {
        setError('');
        const changes = changedFields(values, form.formState.defaultValues, SELLER_PROFILE_FIELDS);
        if (!Object.keys(changes).length) return;
        save.mutate(changes, {
            onSuccess: (updated) => {
                form.reset(sellerProfileDefaults(updated));
                toast.success(updated.is_visible ? 'Profile saved. It’s live.' : 'Profile saved');
            },
            onError: (err) =>
                setError(applyServerErrors(form, err, SELLER_PROFILE_FIELDS, 'Could not save your profile. Please try again.')),
        });
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
                {error && (
                    <Alert variant="destructive">
                        <CircleAlert />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}

                <Card className="gap-4">
                    <CardHeader>
                        <CardTitle className="text-base">Visibility</CardTitle>
                        <CardDescription>Public profiles appear in the seller directory and on your services and articles.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <FormField
                            control={form.control}
                            name="is_public"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between gap-4 rounded-md border border-border p-3">
                                    <div className="space-y-0.5">
                                        <FormLabel className="cursor-pointer">Show my profile publicly</FormLabel>
                                        <FormDescription>Your hourly rate and email always stay private.</FormDescription>
                                    </div>
                                    <FormControl>
                                        <Switch
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                            disabled={busy}
                                            className="cursor-pointer"
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />
                        <VisibilityStatus profile={profile} />
                        {dirty && (
                            <p className="text-xs text-muted-foreground">The status above shows your last saved profile.</p>
                        )}
                    </CardContent>
                </Card>

                <Card className="gap-4">
                    <CardHeader>
                        <CardTitle className="text-base">About you</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <ProfileSummary profile={profile} />
                        <ProfileBasicsFields form={form} disabled={busy} />
                    </CardContent>
                </Card>

                <Card className="gap-4">
                    <CardHeader>
                        <CardTitle className="text-base">Skills and languages</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <SkillsField form={form} disabled={busy} />
                        <LanguagesField form={form} disabled={busy} />
                    </CardContent>
                </Card>

                {/* Sticks to the bottom of the screen only while there is something to save. */}
                <div
                    className={cn(
                        'flex items-center justify-end gap-2',
                        dirty &&
                            'sticky bottom-0 z-10 -mx-3 border-t border-border bg-background/95 px-3 py-3 lg:-mx-6 lg:px-6',
                    )}
                >
                    {dirty && (
                        <>
                            <span className="mr-auto text-sm text-muted-foreground">Unsaved changes</span>
                            <Button
                                type="button"
                                variant="ghost"
                                className="cursor-pointer"
                                disabled={busy}
                                onClick={() => {
                                    form.reset(sellerProfileDefaults(profile));
                                    setError('');
                                }}
                            >
                                Discard
                            </Button>
                        </>
                    )}
                    <Button type="submit" className="cursor-pointer" disabled={!dirty || busy}>
                        {busy && <Loader2 className="animate-spin" />}
                        Save profile
                    </Button>
                </div>
            </form>
        </Form>
    );
}

/** Seller dashboard › Public profile: edit what /sellers/<slug> shows, opt in, and read enquiries. */
export default function SellerProfileTab() {
    const { data: profile, isPending, isError, error, refetch } = useSellerProfile();

    return (
        <div className="space-y-4">
            <PageHeader
                title="Public profile"
                description="Your storefront page: who you are, what you do, and how clients can reach you."
                actions={
                    profile?.is_visible ? (
                        <Button asChild variant="outline" className="h-9">
                            <Link href={`/sellers/${profile.slug}`} target="_blank" rel="noopener">
                                <ExternalLink />
                                View public page
                            </Link>
                        </Button>
                    ) : null
                }
            />
            {isError ? (
                <ErrorState title="Could not load your profile" error={error} onRetry={refetch} />
            ) : (
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    {isPending ? (
                        <div className="space-y-4">
                            <Skeleton className="h-40" />
                            <Skeleton className="h-96" />
                        </div>
                    ) : (
                        <ProfileEditor profile={profile} />
                    )}
                    <LeadsCard isVisible={Boolean(profile?.is_visible)} />
                </div>
            )}
        </div>
    );
}
