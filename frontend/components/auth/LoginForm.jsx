'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Eye, EyeOff, LayoutDashboard, Loader2, LogOut, Mail } from 'lucide-react';
import { api } from '@/lib/api';
import { markSignedOut } from '@/lib/auth-hint';
import { contact } from '@/lib/site-config';
import { loginSchema, otpSchema, postLoginPath } from '@/lib/schemas/auth';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import AuthShell from './AuthShell';
import GoogleSignInButton from './GoogleSignInButton';

function clearTokens() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    document.cookie = 'admin_session=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
    markSignedOut();
}

function displayName(user) {
    return user.first_name && user.last_name ? `${user.first_name} ${user.last_name}` : user.username;
}

/** Sign in: username + password, then a 6-digit code when the account has 2FA; or Google. */
export default function LoginForm() {
    const router = useRouter();
    const from = useSearchParams().get('from') || '/admin';

    const [checkingSession, setCheckingSession] = useState(true);
    const [existingUser, setExistingUser] = useState(null);
    const [view, setView] = useState('login'); // 'login' | 'forgot'
    const [requires2FA, setRequires2FA] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [error, setError] = useState('');

    const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { username: '', password: '', otp: '' } });

    // Already signed in? Offer to continue instead of showing the form.
    useEffect(() => {
        let alive = true;
        (async () => {
            const token = localStorage.getItem('access_token');
            if (token) {
                try {
                    const user = await api.getMe();
                    if (alive) setExistingUser(user);
                } catch {
                    clearTokens(); // expired or invalid
                }
            }
            if (alive) setCheckingSession(false);
        })();
        return () => {
            alive = false;
        };
    }, []);

    const onSubmit = async (values) => {
        setError('');
        if (requires2FA) {
            const otp = otpSchema.safeParse(values.otp ?? '');
            if (!otp.success) {
                form.setError('otp', { message: otp.error.issues[0].message });
                return;
            }
        }
        setSubmitting(true);
        try {
            await api.login(values.username, values.password, requires2FA ? values.otp.trim() : undefined);
            const user = await api.getMe();
            setRequires2FA(false);
            router.push(postLoginPath(user, from));
        } catch (err) {
            if (err.data?.requires_otp) {
                setRequires2FA(true);
            } else if (err.data?.otp) {
                form.setError('otp', { message: err.data.otp[0] || 'Invalid code.' });
            } else {
                setError(err.message || 'Wrong username or password.');
            }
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
            setError(err.message || 'Google sign-in failed. Please try again.');
            setGoogleLoading(false);
        }
    };

    if (checkingSession) {
        return (
            <AuthShell title="Sign in">
                <div className="space-y-4" aria-busy="true" aria-label="Checking your session">
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-11 w-full" />
                </div>
            </AuthShell>
        );
    }

    if (existingUser) {
        return (
            <AuthShell title="You're signed in" description="Continue where you left off, or use a different account.">
                <div className="rounded-2xl border border-border bg-card p-6">
                    <div className="flex items-center gap-4">
                        <Avatar className="size-12">
                            <AvatarFallback className="bg-accent font-semibold text-brand-ink">
                                {displayName(existingUser).slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">{displayName(existingUser)}</p>
                            <p className="text-sm text-muted-foreground">{existingUser.is_staff ? 'Administrator' : 'Client account'}</p>
                        </div>
                    </div>
                    <div className="mt-6 flex flex-col gap-3">
                        <Button className="h-11 gap-2" onClick={() => router.push(postLoginPath(existingUser, from))}>
                            <LayoutDashboard className="size-4" aria-hidden="true" />
                            {existingUser.is_staff ? 'Open the admin' : 'Open your dashboard'}
                        </Button>
                        <Button
                            variant="outline"
                            className="h-11 gap-2"
                            onClick={async () => {
                                await api.logout();
                                setExistingUser(null);
                            }}
                        >
                            <LogOut className="size-4" aria-hidden="true" />
                            Use a different account
                        </Button>
                    </div>
                </div>
            </AuthShell>
        );
    }

    if (view === 'forgot') {
        // There is no emailed reset link yet (docs/10-auth-security.md, R1 remaining gap),
        // so this says how to get back in instead of pretending to send one.
        return (
            <AuthShell title="Forgot your password?" description="Resetting by email isn't available yet. Here's how to get back in.">
                <ol className="space-y-4">
                    <li className="rounded-2xl border border-border bg-card p-5">
                        <p className="font-semibold text-foreground">Signed up with Google?</p>
                        <p className="mt-1 text-muted-foreground">Go back and use “Continue with Google”. No password needed.</p>
                    </li>
                    <li className="rounded-2xl border border-border bg-card p-5">
                        <p className="font-semibold text-foreground">Otherwise, email us</p>
                        <p className="mt-1 text-muted-foreground">
                            Send a message from the address on your account and we&apos;ll reset it for you.
                        </p>
                        <Button asChild variant="outline" className="mt-4 h-11 gap-2">
                            <a href={`mailto:${contact.email}?subject=${encodeURIComponent('Password reset')}`}>
                                <Mail className="size-4" aria-hidden="true" />
                                {contact.email}
                            </a>
                        </Button>
                    </li>
                </ol>
                <Button variant="ghost" className="mt-6 h-11 gap-2" onClick={() => setView('login')}>
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Back to sign in
                </Button>
            </AuthShell>
        );
    }

    return (
        <AuthShell
            title={requires2FA ? 'Enter your code' : 'Sign in'}
            description={requires2FA ? 'Your account uses two-factor authentication.' : 'Clients, sellers and staff all sign in here.'}
            footer={
                <>
                    No account yet?{' '}
                    <Link href="/admin/register" className="font-medium text-brand-ink underline underline-offset-4">
                        Create one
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

                    <FormField
                        control={form.control}
                        name="username"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Username</FormLabel>
                                <FormControl>
                                    <Input autoComplete="username" className="h-11" readOnly={requires2FA} {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="password"
                        render={({ field }) => (
                            <FormItem>
                                <div className="flex items-center justify-between">
                                    <FormLabel>Password</FormLabel>
                                    {!requires2FA ? (
                                        <Button type="button" variant="link" className="h-auto p-0 text-sm text-brand-ink" onClick={() => setView('forgot')}>
                                            Forgot password?
                                        </Button>
                                    ) : null}
                                </div>
                                <div className="relative">
                                    <FormControl>
                                        <Input
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="current-password"
                                            className="h-11 pr-11"
                                            readOnly={requires2FA}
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
                            </FormItem>
                        )}
                    />

                    {requires2FA ? (
                        <FormField
                            control={form.control}
                            name="otp"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Authentication code</FormLabel>
                                    <FormControl>
                                        <Input
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            maxLength={6}
                                            autoFocus
                                            className="h-11 font-mono tracking-[0.3em]"
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormDescription>The 6-digit code from your authenticator app.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    ) : null}

                    <Button type="submit" className="h-11 w-full gap-2" disabled={submitting}>
                        {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                        {requires2FA ? 'Verify and sign in' : 'Sign in'}
                    </Button>

                    {requires2FA ? (
                        <Button
                            type="button"
                            variant="ghost"
                            className="h-11 w-full gap-2"
                            onClick={() => {
                                setRequires2FA(false);
                                form.setValue('otp', '');
                                setError('');
                            }}
                        >
                            <ArrowLeft className="size-4" aria-hidden="true" />
                            Back
                        </Button>
                    ) : null}
                </form>
            </Form>

            {!requires2FA && process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? (
                <>
                    <div className="my-6 flex items-center gap-3 text-sm text-muted-foreground">
                        <Separator className="flex-1" />
                        or
                        <Separator className="flex-1" />
                    </div>
                    <GoogleSignInButton onCredential={onGoogle} loading={googleLoading} />
                </>
            ) : null}
        </AuthShell>
    );
}
