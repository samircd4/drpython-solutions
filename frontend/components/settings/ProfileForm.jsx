'use client';

import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import AvatarField from '@/components/settings/AvatarField';
import { useUpdateProfile, useUsernameAvailability } from '@/hooks/useAccount';
import { applyServerErrors } from '@/lib/form-errors';
import { PROFILE_FIELDS, changedProfileFields, profileDefaults, profileSchema } from '@/lib/schemas/account';

function roleLabel(user) {
    if (user?.is_staff) return 'Staff';
    if (user?.is_both) return 'Client and seller';
    if (user?.is_seller) return 'Seller';
    return 'Client';
}

/**
 * Personal info for the signed-in user (any role). Sends only what changed.
 * `onUserChange(user)` gets the saved user, for screens that keep their own copy.
 */
export default function ProfileForm({ user, onUserChange }) {
    const form = useForm({ resolver: zodResolver(profileSchema), defaultValues: profileDefaults(user) });
    const [avatarFile, setAvatarFile] = useState(null);
    const [error, setError] = useState('');
    const save = useUpdateProfile({ onUserChange });

    const username = useWatch({ control: form.control, name: 'username' });
    const availability = useUsernameAvailability(username, user?.username);

    const busy = save.isPending;
    const canSave = (form.formState.isDirty || Boolean(avatarFile)) && !busy;

    function onSubmit(values) {
        setError('');
        if (availability.status === 'taken') {
            form.setError('username', { message: availability.message }, { shouldFocus: true });
            return;
        }
        const changes = changedProfileFields(values, user);
        if (avatarFile) changes.avatar = avatarFile;
        if (!Object.keys(changes).length) return;

        save.mutate(changes, {
            onSuccess: (updated) => {
                form.reset(profileDefaults(updated));
                setAvatarFile(null);
                toast.success('Profile saved');
            },
            onError: (err) => {
                const rest = applyServerErrors(form, err, PROFILE_FIELDS, 'Could not save your profile. Please try again.');
                const avatarError = err?.data?.avatar;
                setError([rest, avatarError && `Photo: ${[].concat(avatarError).join(' ')}`].filter(Boolean).join(' '));
            },
        });
    }

    return (
        <Card className="max-w-2xl">
            <CardHeader>
                <CardTitle>Personal info</CardTitle>
                <CardDescription>Your name, username, email and profile photo.</CardDescription>
            </CardHeader>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
                    <CardContent className="space-y-5">
                        {error && (
                            <Alert variant="destructive">
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}

                        <AvatarField user={user} value={avatarFile} onChange={setAvatarFile} disabled={busy} />

                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField
                                control={form.control}
                                name="first_name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>First name</FormLabel>
                                        <FormControl>
                                            <Input autoComplete="given-name" disabled={busy} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="last_name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Last name</FormLabel>
                                        <FormControl>
                                            <Input autoComplete="family-name" disabled={busy} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="username"
                            render={({ field, fieldState }) => (
                                <FormItem>
                                    <FormLabel>Username</FormLabel>
                                    <FormControl>
                                        <Input
                                            autoComplete="username"
                                            autoCapitalize="none"
                                            spellCheck={false}
                                            disabled={busy}
                                            aria-invalid={fieldState.invalid || availability.status === 'taken' || undefined}
                                            {...field}
                                        />
                                    </FormControl>
                                    {!fieldState.error && availability.status === 'checking' && (
                                        <FormDescription className="flex items-center gap-1.5">
                                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                            Checking availability…
                                        </FormDescription>
                                    )}
                                    {!fieldState.error && availability.status === 'available' && (
                                        <FormDescription className="flex items-center gap-1.5 text-brand-ink">
                                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                            {availability.message || 'Username is available.'}
                                        </FormDescription>
                                    )}
                                    {!fieldState.error && availability.status === 'taken' && (
                                        <p role="alert" className="text-sm text-destructive">
                                            {availability.message}
                                        </p>
                                    )}
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Email</FormLabel>
                                    <FormControl>
                                        <Input type="email" autoComplete="email" disabled={busy} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <Separator />

                        <dl className="grid gap-2 text-sm sm:grid-cols-2">
                            <div className="flex justify-between gap-4 sm:block">
                                <dt className="text-muted-foreground">Account type</dt>
                                <dd className="font-medium text-foreground">{roleLabel(user)}</dd>
                            </div>
                            {user?.date_joined && (
                                <div className="flex justify-between gap-4 sm:block">
                                    <dt className="text-muted-foreground">Member since</dt>
                                    <dd className="font-medium text-foreground">
                                        {new Date(user.date_joined).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                                    </dd>
                                </div>
                            )}
                        </dl>
                    </CardContent>
                    <CardFooter className="justify-end gap-2 border-t pt-6">
                        {(form.formState.isDirty || avatarFile) && (
                            <Button
                                type="button"
                                variant="ghost"
                                disabled={busy}
                                onClick={() => {
                                    form.reset(profileDefaults(user));
                                    setAvatarFile(null);
                                    setError('');
                                }}
                            >
                                Discard changes
                            </Button>
                        )}
                        <Button type="submit" disabled={!canSave}>
                            {busy && <Loader2 className="animate-spin" />}
                            Save changes
                        </Button>
                    </CardFooter>
                </form>
            </Form>
        </Card>
    );
}
