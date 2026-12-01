'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { markSignedIn } from '@/lib/auth-hint';

/**
 * Step 1 of a marketplace order: record the brief as a lead. Best effort; the
 * order dialog moves on even if this fails (checkout records the order too).
 */
export function useSubmitServiceOrder() {
    return useMutation({
        mutationFn: ({ serviceId, tier, name, email, notes }) =>
            api.submitServiceOrder(serviceId, { tier, name, email, notes }),
    });
}

/**
 * Step 2: Stripe Checkout. The server prices the order from service + tier;
 * never send an amount. A new guest account comes back with tokens, which are
 * stored so the Stripe return page can load the client dashboard.
 */
export function useServiceCheckout() {
    return useMutation({
        mutationFn: (payload) => api.createCheckoutSession(payload),
        onSuccess: (data) => {
            if (data?.access && data?.refresh) {
                localStorage.setItem('access_token', data.access);
                localStorage.setItem('refresh_token', data.refresh);
                document.cookie = `admin_session=${data.access}; path=/; max-age=86400; SameSite=Lax`;
                markSignedIn();
            }
        },
    });
}
