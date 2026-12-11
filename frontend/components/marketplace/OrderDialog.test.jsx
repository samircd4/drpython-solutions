import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrderDialog from './OrderDialog';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
    api: {
        getMe: vi.fn(),
        createCheckoutSession: vi.fn(),
    },
}));

const service = { id: 'SVC-001', slug: 'price-monitor', title: 'Price monitoring' };
const tier = { key: 'standard', title: 'Standard', price: 250, delivery: '5 days', desc: '', revisions: 2, features: [] };

function renderDialog() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <OrderDialog open onOpenChange={() => {}} service={service} tier={tier} />
        </QueryClientProvider>,
    );
}

describe('OrderDialog', () => {
    const realLocation = window.location;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
    });

    it('has two steps, Payment and Done, and no brief form', () => {
        renderDialog();
        const progress = screen.getByRole('list', { name: 'Order progress' });
        expect(progress).toHaveTextContent('Payment');
        expect(progress).toHaveTextContent('Done');
        expect(progress).not.toHaveTextContent('Brief');
        expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
        // $250 is over the deposit threshold: 50% due now.
        expect(screen.getByText('$125')).toBeInTheDocument();
    });

    it('sends only service and tier, then follows the Stripe url', async () => {
        Object.defineProperty(window, 'location', { configurable: true, value: { href: 'http://localhost/' } });
        api.createCheckoutSession.mockResolvedValue({ url: 'https://checkout.stripe.test/s', project_id: 'PRJ-1' });
        const user = userEvent.setup();
        renderDialog();

        await user.click(screen.getByRole('button', { name: /pay \$125 securely/i }));
        await waitFor(() => expect(window.location.href).toBe('https://checkout.stripe.test/s'));
        const payload = api.createCheckoutSession.mock.calls[0][0];
        expect(payload).toEqual({ service: 'SVC-001', tier: 'standard' });
        expect(payload).not.toHaveProperty('price');
    });

    it('shows Done with a link to the project when no payment page is needed', async () => {
        api.createCheckoutSession.mockResolvedValue({ project_id: 'PRJ-7' });
        const user = userEvent.setup();
        renderDialog();

        await user.click(screen.getByRole('button', { name: /pay .* securely/i }));
        expect(await screen.findByText('Order placed')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Add your requirements' })).toHaveAttribute('href', '/dashboard/projects/PRJ-7');
    });

    it('shows the server error when checkout cannot start', async () => {
        api.createCheckoutSession.mockRejectedValue(
            Object.assign(new Error('Bad Request'), { status: 400, data: { detail: 'You cannot buy your own service.' } }),
        );
        const user = userEvent.setup();
        renderDialog();

        await user.click(screen.getByRole('button', { name: /pay .* securely/i }));
        expect(await screen.findByText('You cannot buy your own service.')).toBeInTheDocument();
    });
});
