'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, ShieldCheck, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useOtpChange, useOtpGenerate } from '@/hooks/useAccount';
import { applyServerErrors } from '@/lib/form-errors';
import { otpSchema } from '@/lib/schemas/auth';

const codeSchema = z.object({ otp: otpSchema });

/** The 6-digit code form shared by "turn on" and "turn off". */
function CodeForm({ action, onUserChange, onDone, submitLabel, destructive = false }) {
    const form = useForm({ resolver: zodResolver(codeSchema), defaultValues: { otp: '' } });
    const [error, setError] = useState('');
    const change = useOtpChange(action, { onUserChange });

    function onSubmit({ otp }) {
        setError('');
        change.mutate(otp, {
            onSuccess: () => {
                toast.success(action === 'enable' ? 'Two-factor authentication is on' : 'Two-factor authentication is off');
                onDone();
            },
            onError: (err) => setError(applyServerErrors(form, err, ['otp'], 'That code didn’t work. Try the newest one.')),
        });
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
                {error && (
                    <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                <FormField
                    control={form.control}
                    name="otp"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>6-digit code</FormLabel>
                            <FormControl>
                                <Input
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    maxLength={6}
                                    placeholder="000000"
                                    className="max-w-40 font-mono tracking-widest"
                                    disabled={change.isPending}
                                    {...field}
                                />
                            </FormControl>
                            <FormDescription>From your authenticator app.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <div className="flex flex-wrap gap-2">
                    <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={change.isPending}>
                        {change.isPending && <Loader2 className="animate-spin" />}
                        {submitLabel}
                    </Button>
                    <Button type="button" variant="ghost" disabled={change.isPending} onClick={onDone}>
                        Cancel
                    </Button>
                </div>
            </form>
        </Form>
    );
}

/** Turn TOTP two-factor sign-in on or off. */
export default function TwoFactorCard({ user, onUserChange }) {
    const [step, setStep] = useState('idle'); // idle | setup | disable
    const generate = useOtpGenerate();
    const enabled = Boolean(user?.otp_enabled);

    function startSetup() {
        generate.mutate(undefined, {
            onSuccess: () => setStep('setup'),
            onError: () => toast.error('Could not start the setup. Please try again.'),
        });
    }

    function done() {
        setStep('idle');
        generate.reset();
    }

    const secret = generate.data;

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>Two-factor authentication</CardTitle>
                    <Badge variant={enabled ? 'default' : 'secondary'}>{enabled ? 'On' : 'Off'}</Badge>
                </div>
                <CardDescription>Ask for a code from your authenticator app when you sign in.</CardDescription>
            </CardHeader>
            <CardContent>
                {step === 'idle' &&
                    (enabled ? (
                        <Button variant="outline" onClick={() => setStep('disable')}>
                            <ShieldOff />
                            Turn off
                        </Button>
                    ) : (
                        <Button onClick={startSetup} disabled={generate.isPending}>
                            {generate.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                            Turn on
                        </Button>
                    ))}

                {step === 'setup' && secret && (
                    <div className="space-y-5">
                        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                            <li>Scan the QR code with an authenticator app (Google Authenticator, Authy, 1Password…).</li>
                            <li>Enter the 6-digit code it shows.</li>
                        </ol>
                        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                            {/* White on purpose: scanners need a light quiet zone around the code. */}
                            <div className="rounded-lg bg-white p-3">
                                {/* R14 (open): this sends the provisioning URI to a third-party QR service. */}
                                {/* eslint-disable-next-line @next/next/no-img-element -- external, unoptimised QR image */}
                                <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(secret.provisioning_uri)}`}
                                    alt="QR code for your authenticator app"
                                    width={180}
                                    height={180}
                                />
                            </div>
                            <div className="min-w-0 space-y-1 text-sm">
                                <p className="text-muted-foreground">Can’t scan it? Enter this key instead:</p>
                                <code className="block break-all rounded-md bg-muted px-2 py-1 font-mono text-foreground">{secret.secret}</code>
                            </div>
                        </div>
                        <CodeForm action="enable" onUserChange={onUserChange} onDone={done} submitLabel="Verify and turn on" />
                    </div>
                )}

                {step === 'disable' && (
                    <div className="space-y-4">
                        <Alert>
                            <AlertDescription>Turning this off also signs you out on your other devices.</AlertDescription>
                        </Alert>
                        <CodeForm action="disable" onUserChange={onUserChange} onDone={done} submitLabel="Turn off" destructive />
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
