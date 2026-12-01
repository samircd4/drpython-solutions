'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
import { ArrowLeft, ArrowRight, CalendarIcon, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useServiceCheckout, useSubmitServiceOrder } from '@/hooks/useServiceOrder';
import { serviceOrderSchema, toIsoDate } from '@/lib/schemas/services';
import { amountDueNow, DEPOSIT_PERCENTAGE, formatPrice, serviceHref } from '@/lib/service-utils';

const STEPS = ['Brief', 'Payment', 'Done'];

function StepIndicator({ step }) {
    return (
        <ol className="flex items-center gap-2 font-mono text-xs text-muted-foreground" aria-label="Order progress">
            {STEPS.map((label, i) => {
                const n = i + 1;
                const state = n < step ? 'done' : n === step ? 'current' : 'todo';
                return (
                    <li key={label} className="flex items-center gap-2" aria-current={state === 'current' ? 'step' : undefined}>
                        <span
                            className={cn(
                                'inline-flex size-6 items-center justify-center rounded-full border border-border',
                                state === 'current' && 'border-primary bg-primary text-primary-foreground',
                                state === 'done' && 'border-primary text-brand-ink',
                            )}
                        >
                            {n}
                        </span>
                        <span className={cn(state === 'current' && 'font-medium text-foreground')}>{label}</span>
                        {n < STEPS.length ? <span aria-hidden="true" className="h-px w-4 bg-border" /> : null}
                    </li>
                );
            })}
        </ol>
    );
}

/**
 * Marketplace order: brief → Stripe Checkout → done.
 * `tier` is a normalised tier from lib/service-utils (display only; the server prices the order).
 */
export default function OrderDialog({ open, onOpenChange, service, tier }) {
    const [step, setStep] = useState(1);
    const returnFocus = useReturnFocus();
    const { data: me } = useMe();
    const submitOrder = useSubmitServiceOrder();
    const checkout = useServiceCheckout();

    const form = useForm({
        resolver: zodResolver(serviceOrderSchema),
        defaultValues: { name: '', email: '', deadline: undefined, requirements: '' },
    });

    // Prefill name and email for signed-in users without overwriting what they typed.
    useEffect(() => {
        if (!open || !me) return;
        const fullName = `${me.first_name || ''} ${me.last_name || ''}`.trim() || me.username || '';
        if (!form.getValues('name') && fullName) form.setValue('name', fullName);
        if (!form.getValues('email') && me.email) form.setValue('email', me.email);
    }, [open, me, form]);

    const handleOpenChange = (next) => {
        if (!next) {
            setStep(1);
            checkout.reset();
        }
        onOpenChange(next);
    };

    if (!service || !tier) return null;

    const { isDeposit, due } = amountDueNow(tier.price);
    const err = checkout.error;
    const needsSignIn = err?.status === 409;
    const errorMessage = err ? err.data?.tier?.[0] || err.data?.service?.[0] || err.data?.detail || err.message : '';
    const signInHref = `/admin/login?from=${encodeURIComponent(serviceHref(service))}`;

    const onBrief = (values) => {
        // Best effort: record the lead, but never block the order on it.
        submitOrder.mutate({
            serviceId: service.id,
            tier: tier.key,
            name: values.name,
            email: values.email,
            notes: values.requirements,
        });
        setStep(2);
    };

    const onPay = () => {
        const values = form.getValues();
        checkout.mutate(
            {
                service: service.id,
                tier: tier.key,
                name: values.name,
                email: values.email,
                requirements: values.requirements,
                deadline: toIsoDate(values.deadline),
            },
            {
                onSuccess: (data) => {
                    if (data?.url) window.location.href = data.url;
                    else setStep(3);
                },
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent {...returnFocus} className="theme-light max-h-[calc(100dvh-2rem)] gap-6 overflow-y-auto bg-background text-foreground sm:max-w-xl">
                <DialogHeader className="gap-3 pr-8 text-left">
                    <StepIndicator step={step} />
                    <DialogTitle className="font-display text-2xl font-semibold tracking-tight">
                        {step === 1 ? 'Tell us what you need' : step === 2 ? 'Review and pay' : 'Order placed'}
                    </DialogTitle>
                    <DialogDescription>
                        {service.title} · <span className="font-medium text-brand-ink">{tier.title}</span> ·{' '}
                        <span className="font-mono">{formatPrice(tier.price)}</span>
                    </DialogDescription>
                </DialogHeader>

                {step === 1 ? (
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onBrief)} className="space-y-5" noValidate>
                            <div className="grid gap-5 sm:grid-cols-2">
                                <FormField
                                    control={form.control}
                                    name="name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Full name</FormLabel>
                                            <FormControl>
                                                <Input autoComplete="name" className="h-11" {...field} />
                                            </FormControl>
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
                                                <Input type="email" autoComplete="email" className="h-11" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>

                            <FormField
                                control={form.control}
                                name="deadline"
                                render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Deadline (optional)</FormLabel>
                                        <Popover>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        className={cn(
                                                            'h-11 justify-start gap-2 font-normal',
                                                            !field.value && 'text-muted-foreground',
                                                        )}
                                                    >
                                                        <CalendarIcon className="size-4" aria-hidden="true" />
                                                        {field.value ? format(field.value, 'PPP') : 'Pick a date'}
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="theme-light w-auto p-0" align="start">
                                                <Calendar
                                                    mode="single"
                                                    selected={field.value}
                                                    onSelect={field.onChange}
                                                    disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
                                                />
                                            </PopoverContent>
                                        </Popover>
                                        <FormDescription>
                                            Delivery for this package is {tier.delivery || 'agreed after the brief'}.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="requirements"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>What do you need?</FormLabel>
                                        <FormControl>
                                            <Textarea
                                                rows={5}
                                                placeholder="The site or data source, what you want out of it, and where it should go."
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <Button type="submit" className="h-11 w-full gap-2">
                                Continue to payment
                                <ArrowRight className="size-4" aria-hidden="true" />
                            </Button>
                        </form>
                    </Form>
                ) : null}

                {step === 2 ? (
                    <div className="space-y-5">
                        <dl className="space-y-3 rounded-xl border border-border bg-card p-5">
                            <div className="flex items-center justify-between gap-4">
                                <dt className="text-muted-foreground">Package total</dt>
                                <dd className="font-mono font-medium">{formatPrice(tier.price)}</dd>
                            </div>
                            <Separator />
                            <div className="flex items-center justify-between gap-4">
                                <dt>
                                    <span className="font-semibold">{isDeposit ? `Deposit due now (${DEPOSIT_PERCENTAGE}%)` : 'Due now'}</span>
                                    <span className="block text-sm text-muted-foreground">
                                        {isDeposit ? 'The rest is invoiced at delivery.' : 'Paid in full upfront.'}
                                    </span>
                                </dt>
                                <dd className="font-mono text-2xl font-semibold text-brand-ink">{formatPrice(due)}</dd>
                            </div>
                        </dl>

                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Lock className="size-4 shrink-0" aria-hidden="true" />
                            Payment runs on Stripe Checkout. The final amount is set by our server from this package.
                        </p>

                        {err ? (
                            <Alert variant="destructive">
                                <AlertTitle>Payment couldn&apos;t start</AlertTitle>
                                <AlertDescription>
                                    <p>{errorMessage}</p>
                                    {needsSignIn ? (
                                        <Link href={signInHref} className="mt-1 font-medium underline underline-offset-4">
                                            Sign in to continue
                                        </Link>
                                    ) : null}
                                </AlertDescription>
                            </Alert>
                        ) : null}

                        <div className="flex flex-col-reverse gap-3 sm:flex-row">
                            <Button
                                type="button"
                                variant="outline"
                                className="h-11 gap-2"
                                onClick={() => setStep(1)}
                                disabled={checkout.isPending}
                            >
                                <ArrowLeft className="size-4" aria-hidden="true" />
                                Edit brief
                            </Button>
                            <Button type="button" className="h-11 flex-1 gap-2" onClick={onPay} disabled={checkout.isPending}>
                                {checkout.isPending ? (
                                    <>
                                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                                        Opening Stripe…
                                    </>
                                ) : (
                                    <>Pay {formatPrice(due)} securely</>
                                )}
                            </Button>
                        </div>
                    </div>
                ) : null}

                {step === 3 ? (
                    <div className="space-y-5 py-2">
                        <CheckCircle2 className="size-10 text-brand-ink" aria-hidden="true" />
                        <p className="max-w-prose leading-relaxed text-muted-foreground">
                            Thanks, {form.getValues('name').split(' ')[0] || 'there'}. We&apos;ll email{' '}
                            <span className="font-medium text-foreground">{form.getValues('email')}</span> within 24 hours
                            with next steps. You can follow the project in your dashboard.
                        </p>
                        <div className="flex flex-col gap-3 sm:flex-row">
                            <Button asChild className="h-11">
                                <Link href="/dashboard">Open dashboard</Link>
                            </Button>
                            <Button variant="outline" className="h-11" onClick={() => handleOpenChange(false)}>
                                Close
                            </Button>
                        </div>
                    </div>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
