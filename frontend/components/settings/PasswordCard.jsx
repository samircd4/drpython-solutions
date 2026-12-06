'use client';

import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import PasswordChecklist from '@/components/auth/PasswordChecklist';
import { useChangePassword } from '@/hooks/useAccount';
import { applyServerErrors } from '@/lib/form-errors';
import { PASSWORD_FIELDS, passwordChangeSchema } from '@/lib/schemas/account';

const EMPTY = { old_password: '', new_password: '', confirm_password: '' };

/**
 * Change the password. Accounts made at guest checkout have no password yet: they set one
 * without the current-password field (the server allows that only for them).
 */
export default function PasswordCard({ user }) {
    const [justSet, setJustSet] = useState(false);
    // Whether the account already has a password (guest-checkout accounts start without one).
    const alreadySet = justSet || user?.has_usable_password !== false;
    const schema = useMemo(() => passwordChangeSchema({ hasPassword: alreadySet }), [alreadySet]);
    const form = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY });
    const [error, setError] = useState('');
    const change = useChangePassword();
    const newPassword = useWatch({ control: form.control, name: 'new_password' });

    function onSubmit(values) {
        setError('');
        const payload = {
            new_password: values.new_password,
            confirm_password: values.confirm_password,
            ...(alreadySet ? { old_password: values.old_password } : {}),
        };
        change.mutate(payload, {
            onSuccess: () => {
                form.reset(EMPTY);
                if (alreadySet) {
                    toast.success('Password changed');
                } else {
                    toast.success('Password set. You can now sign in with your email and this password.');
                    window.dispatchEvent(new Event('drpython:password-set'));
                    setJustSet(true);
                }
            },
            onError: (err) => setError(applyServerErrors(form, err, PASSWORD_FIELDS, 'Could not change your password. Please try again.')),
        });
    }

    const busy = change.isPending;

    return (
        <Card id="password">
            <CardHeader>
                <CardTitle>{alreadySet ? 'Change password' : 'Set a password'}</CardTitle>
                <CardDescription>
                    {alreadySet
                        ? 'Use a password you don’t use anywhere else.'
                        : 'Your account was created at checkout. Set a password so you can sign in again later.'}
                </CardDescription>
            </CardHeader>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
                    <CardContent className="space-y-4">
                        {error && (
                            <Alert variant="destructive">
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}
                        {/* Lets password managers tie the new password to this account. */}
                        <input type="text" name="username" autoComplete="username" value={user?.username ?? ''} readOnly hidden />
                        {alreadySet && (
                            <FormField
                                control={form.control}
                                name="old_password"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Current password</FormLabel>
                                        <FormControl>
                                            <Input type="password" autoComplete="current-password" disabled={busy} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}
                        <FormField
                            control={form.control}
                            name="new_password"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>New password</FormLabel>
                                    <FormControl>
                                        <Input type="password" autoComplete="new-password" disabled={busy} {...field} />
                                    </FormControl>
                                    <PasswordChecklist value={newPassword} showErrors={form.formState.isSubmitted} />
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="confirm_password"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Confirm new password</FormLabel>
                                    <FormControl>
                                        <Input type="password" autoComplete="new-password" disabled={busy} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </CardContent>
                    <CardFooter className="justify-end border-t pt-6">
                        <Button type="submit" disabled={busy}>
                            {busy && <Loader2 className="animate-spin" />}
                            {alreadySet ? 'Change password' : 'Set password'}
                        </Button>
                    </CardFooter>
                </form>
            </Form>
        </Card>
    );
}
