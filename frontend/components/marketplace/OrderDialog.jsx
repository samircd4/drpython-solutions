'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useServiceCheckout } from '@/hooks/useServiceOrder';
import { amountDueNow, DEPOSIT_PERCENTAGE, formatPrice } from '@/lib/service-utils';

const STEPS = ['Payment', 'Done'];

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
 * Marketplace order, for a signed-in buyer (ServiceDetailView sends visitors to sign in first):
 * payment → done. Stripe Checkout returns the buyer to their new project, where they write the brief
 * for the seller; "Done" here only shows when no payment page was needed.
 * `tier` is a normalised tier from lib/service-utils (display only; the server prices the order).
 */
export default function OrderDialog({ open, onOpenChange, service, tier }) {
    const [projectId, setProjectId] = useState(null);
    const returnFocus = useReturnFocus();
    const checkout = useServiceCheckout();
    const step = projectId ? 2 : 1;

    const handleOpenChange = (next) => {
        if (!next) {
            setProjectId(null);
            checkout.reset();
        }
        onOpenChange(next);
    };

    if (!service || !tier) return null;

    const { isDeposit, due } = amountDueNow(tier.price);
    const err = checkout.error;
    const errorMessage = err ? err.data?.tier?.[0] || err.data?.service?.[0] || err.data?.detail || err.message : '';

    const onPay = () => {
        checkout.mutate(
            { service: service.id, tier: tier.key },
            {
                onSuccess: (data) => {
                    if (data?.url) window.location.href = data.url;
                    else setProjectId(data?.project_id ?? 'done');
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
                        {step === 1 ? 'Review and pay' : 'Order placed'}
                    </DialogTitle>
                    <DialogDescription>
                        {service.title} · <span className="font-medium text-brand-ink">{tier.title}</span> ·{' '}
                        <span className="font-mono">{formatPrice(tier.price)}</span>
                    </DialogDescription>
                </DialogHeader>

                {step === 1 ? (
                    <div className="space-y-5">
                        <dl className="space-y-3 rounded-xl border border-border bg-card p-5">
                            <div className="flex items-center justify-between gap-4">
                                <dt className="text-muted-foreground">Package total</dt>
                                <dd className="font-mono font-medium">{formatPrice(tier.price)}</dd>
                            </div>
                            {tier.delivery ? (
                                <div className="flex items-center justify-between gap-4">
                                    <dt className="text-muted-foreground">Delivery</dt>
                                    <dd className="font-mono">{tier.delivery}</dd>
                                </div>
                            ) : null}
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

                        <p className="text-sm leading-relaxed text-muted-foreground">
                            After paying you&apos;ll land on your new project, where you tell the seller what you need. They approve
                            the order before work starts.
                        </p>
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Lock className="size-4 shrink-0" aria-hidden="true" />
                            Payment runs on Stripe Checkout. The final amount is set by our server from this package.
                        </p>

                        {err ? (
                            <Alert variant="destructive">
                                <AlertTitle>Payment couldn&apos;t start</AlertTitle>
                                <AlertDescription>
                                    <p>{errorMessage}</p>
                                </AlertDescription>
                            </Alert>
                        ) : null}

                        <Button type="button" className="h-11 w-full gap-2 cursor-pointer" onClick={onPay} disabled={checkout.isPending}>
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
                ) : (
                    <div className="space-y-5 py-2">
                        <CheckCircle2 className="size-10 text-brand-ink" aria-hidden="true" />
                        <p className="max-w-prose leading-relaxed text-muted-foreground">
                            Your order is in. Add your requirements on the project so the seller can review and approve it.
                        </p>
                        <div className="flex flex-col gap-3 sm:flex-row">
                            <Button asChild className="h-11">
                                <Link href={projectId && projectId !== 'done' ? `/dashboard/projects/${projectId}` : '/dashboard/projects'}>
                                    Add your requirements
                                </Link>
                            </Button>
                            <Button variant="outline" className="h-11 cursor-pointer" onClick={() => handleOpenChange(false)}>
                                Close
                            </Button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
