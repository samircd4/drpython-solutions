'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, CheckCircle2, Circle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { loginHref, postLoginPath, registerSchema } from '@/lib/schemas/auth';
import { detectCountry } from '@/lib/geo';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import AuthShell from './AuthShell';
import GoogleSignInButton from './GoogleSignInButton';
import PasswordChecklist from './PasswordChecklist';

// Visible fields only: a server error on `country` (hidden, auto-detected) goes to the form-level alert.
const FIELDS = ['first_name', 'last_name', 'username', 'email', 'password', 'company_name'];
// confirm_password is checked here only; the API never receives it.

function TextField({ control, name, label, description, ...inputProps }) {
    return (
        <FormField
            control={control}
            name={name}
            render={({ field }) => (
                <FormItem>
                    <FormLabel>{label}</FormLabel>
                    <FormControl>
                        <Input className="h-11" {...inputProps} {...field} />
                    </FormControl>
                    {description ? <FormDescription>{description}</FormDescription> : null}
                    <FormMessage />
                </FormItem>
            )}
        />
    );
}

/** Create a client account (username + password, or Google). Same /auth/register/ call as before. */
export default function RegisterForm() {
    const router = useRouter();
    // ?from= (e.g. a seller conversation): where to land once the account exists.
    const from = useSearchParams().get('from');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState('');
    // Live availability check (GET /auth/check-username/) when the username field loses focus.
    const [usernameStatus, setUsernameStatus] = useState(null); // { name, available } | 'checking' | null

    const form = useForm({
        resolver: zodResolver(registerSchema),
        defaultValues: { first_name: '', last_name: '', username: '', email: '', password: '', confirm_password: '', company_name: '', country: '' },
    });
    const [password, confirmPassword] = useWatch({ control: form.control, name: ['password', 'confirm_password'] });
    const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword;

    // Country is not a visible field: it's auto-detected from the visitor's IP (lib/geo.js)
    // and sent with the sign-up. Empty if detection fails (the field is optional server-side).
    useEffect(() => {
        let alive = true;
        detectCountry().then((country) => {
            if (alive && country) form.setValue('country', country);
        });
        return () => {
            alive = false;
        };
    }, [form]);

    const checkUsername = async () => {
        const name = form.getValues('username').trim();
        if (!(await form.trigger('username'))) return setUsernameStatus(null);
        setUsernameStatus('checking');
        try {
            const res = await api.checkUsername(name);
            if (form.getValues('username').trim() !== name) return; // changed while checking
            setUsernameStatus({ name, available: Boolean(res.available) });
            if (!res.available) form.setError('username', { message: res.message || 'Username is already taken.' });
        } catch {
            setUsernameStatus(null); // check unavailable: the server still validates on submit
        }
    };

    const onSubmit = async (values) => {
        setError('');
        setSubmitting(true);
        try {
            const { confirm_password, ...payload } = values;
            await api.register(payload);
            setDone(true);
            setTimeout(() => router.push(postLoginPath(null, from)), 1500);
        } catch (err) {
            const data = err.data && typeof err.data === 'object' ? err.data : null;
            const fieldErrors = data ? Object.entries(data).filter(([k]) => FIELDS.includes(k)) : [];
            fieldErrors.forEach(([field, msgs]) =>
                form.setError(field, { message: Array.isArray(msgs) ? msgs.join(' ') : String(msgs) }, { shouldFocus: true }),
            );
            if (!fieldErrors.length) setError(data?.detail || data?.message || err.message || 'Registration failed. Please check your details.');
            setSubmitting(false);
        }
    };

    const onGoogle = async (credential) => {
        setGoogleLoading(true);
        setError('');
        try {
            const res = await api.googleLogin(credential);
            const user = res.user || (await api.getMe());
            router.push(postLoginPath(user, from));
        } catch (err) {
            setError(err.message || 'Google sign-up failed. Please try again.');
            setGoogleLoading(false);
        }
    };

    if (done) {
        return (
            <AuthShell title="Account created">
                <div className="rounded-2xl border border-border bg-card p-6" role="status">
                    <CheckCircle2 className="size-8 text-brand-ink" aria-hidden="true" />
                    <p className="mt-4 text-muted-foreground">Taking you to your dashboard…</p>
                </div>
            </AuthShell>
        );
    }

    const { control } = form;

    return (
        <AuthShell
            wide
            title="Create an account"
            description="Order services, follow your projects and pay invoices in one place."
            footer={
                <>
                    Already have an account?{' '}
                    <Link href={loginHref(from)} className="font-medium text-brand-ink underline underline-offset-4">
                        Sign in
                    </Link>
                </>
            }
        >
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
                    {error ? (
                        <Alert variant="destructive">
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    ) : null}

                    <div className="grid items-start gap-5 sm:grid-cols-2">
                        <TextField control={control} name="first_name" label="First name" autoComplete="given-name" />
                        <TextField control={control} name="last_name" label="Last name" autoComplete="family-name" />
                    </div>
                    <div className="grid items-start gap-5 sm:grid-cols-2">
                        <FormField
                            control={control}
                            name="username"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Username</FormLabel>
                                    <FormControl>
                                        <Input
                                            className="h-11"
                                            autoComplete="username"
                                            {...field}
                                            onChange={(e) => {
                                                setUsernameStatus(null);
                                                field.onChange(e);
                                            }}
                                            onBlur={() => {
                                                field.onBlur();
                                                checkUsername();
                                            }}
                                        />
                                    </FormControl>
                                    {usernameStatus === 'checking' ? (
                                        <FormDescription>Checking…</FormDescription>
                                    ) : usernameStatus?.available ? (
                                        <FormDescription className="text-brand-ink">Username is available.</FormDescription>
                                    ) : null}
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <TextField control={control} name="email" label="Email" type="email" autoComplete="email" />
                    </div>

                    <FormField
                        control={control}
                        name="password"
                        render={({ field, fieldState }) => (
                            <FormItem>
                                <FormLabel>Password</FormLabel>
                                <div className="relative">
                                    <FormControl>
                                        <Input
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="new-password"
                                            className="h-11 pr-11"
                                            {...field}
                                        />
                                    </FormControl>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="absolute top-0 right-0 size-11"
                                        onClick={() => setShowPassword((s) => !s)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        aria-pressed={showPassword}
                                    >
                                        {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                                    </Button>
                                </div>
                                <FormMessage />
                                <PasswordChecklist value={field.value} showErrors={Boolean(fieldState.error)} />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={control}
                        name="confirm_password"
                        render={({ field, fieldState }) => (
                            <FormItem>
                                <FormLabel>Confirm password</FormLabel>
                                <FormControl>
                                    <Input
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        className="h-11"
                                        {...field}
                                    />
                                </FormControl>
                                <FormMessage />
                                {!fieldState.error ? (
                                    <p
                                        className={cn('flex items-center gap-2 text-sm', passwordsMatch ? 'text-brand-ink' : 'text-muted-foreground')}
                                        aria-live="polite"
                                    >
                                        {passwordsMatch ? (
                                            <Check className="size-4 shrink-0" aria-hidden="true" />
                                        ) : (
                                            <Circle className="size-4 shrink-0" aria-hidden="true" />
                                        )}
                                        {passwordsMatch ? 'Passwords match' : 'Passwords must match'}
                                    </p>
                                ) : null}
                            </FormItem>
                        )}
                    />

                    {/* Country isn't asked for: it's auto-detected (lib/geo.js) and sent with the form. */}
                    <TextField control={control} name="company_name" label="Company (optional)" autoComplete="organization" />

                    <Button type="submit" className="h-11 w-full gap-2" disabled={submitting}>
                        {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                        Create account
                    </Button>
                </form>
            </Form>

            {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? (
                <>
                    <div className="my-6 flex items-center gap-3 text-sm text-muted-foreground">
                        <Separator className="flex-1" />
                        or
                        <Separator className="flex-1" />
                    </div>
                    <GoogleSignInButton onCredential={onGoogle} loading={googleLoading} text="signup_with" />
                </>
            ) : null}
        </AuthShell>
    );
}
