'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/**
 * Marketplace order → Stripe Checkout, for a signed-in buyer. The server prices the order from
 * service + tier (never send an amount) and creates the project for the service's seller, waiting
 * for their approval. Returns { url, project_id }; Stripe sends the buyer back to that project.
 */
export function useServiceCheckout() {
    return useMutation({
        mutationFn: ({ service, tier }) => api.createCheckoutSession({ service, tier }),
    });
}
