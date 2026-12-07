'use client';

import { CircleCheck, CircleSlash } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

const COPY = {
    success: {
        icon: CircleCheck,
        variant: 'success',
        title: 'Payment received',
        body: 'Thanks, your payment went through. The invoice status updates in a moment.',
    },
    canceled: {
        icon: CircleSlash,
        variant: 'warning',
        title: 'Payment canceled',
        body: 'No charge was made. You can pay the invoice again any time.',
    },
};

/** Shown after Stripe Checkout sends the client back (useCheckoutReturn sets `billingNotice`). */
export default function BillingNotice({ billingNotice, onViewBilling }) {
    if (!billingNotice?.kind) return null;
    const { icon: Icon, variant, title, body } = COPY[billingNotice.kind === 'success' ? 'success' : 'canceled'];

    return (
        <div className="px-3 pb-4 lg:px-6">
            <Alert variant={variant} role="status">
                <Icon aria-hidden="true" />
                <AlertTitle>{title}</AlertTitle>
                <AlertDescription className="gap-3 sm:flex sm:items-center sm:justify-between">
                    <p>{body}</p>
                    <Button size="sm" variant="outline" onClick={onViewBilling} className="shrink-0 cursor-pointer">
                        View billing
                    </Button>
                </AlertDescription>
            </Alert>
        </div>
    );
}
