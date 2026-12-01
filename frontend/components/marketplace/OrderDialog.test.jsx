import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OrderDialog from './OrderDialog';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
    api: {
        getMe: vi.fn(),
        submitServiceOrder: vi.fn(),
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

async function fillBrief(user) {
    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('What do you need?'), 'Track 200 competitor prices every morning.');
    await user.click(screen.getByRole('button', { name: /continue to payment/i }));
}

describe('OrderDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.submitServiceOrder.mockResolvedValue({});
    });

    it('shows validation messages for an empty brief', async () => {
        const user = userEvent.setup();
        renderDialog();
        await user.click(screen.getByRole('button', { name: /continue to payment/i }));
        expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
        expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
        expect(screen.getByText('Add a sentence or two about what you need.')).toBeInTheDocument();
        expect(api.submitServiceOrder).not.toHaveBeenCalled();
    });

    it('records the brief, then starts checkout without sending a price', async () => {
        api.createCheckoutSession.mockResolvedValue({});
        const user = userEvent.setup();
        renderDialog();
        await fillBrief(user);

        expect(await screen.findByText('Review and pay')).toBeInTheDocument();
        expect(api.submitServiceOrder).toHaveBeenCalledWith('SVC-001', {
            tier: 'standard',
            name: 'Ada Lovelace',
            email: 'ada@example.com',
            notes: 'Track 200 competitor prices every morning.',
        });
        // $250 is over the deposit threshold: 50% due now.
        expect(screen.getByText('$125')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /pay \$125 securely/i }));
        await waitFor(() => expect(api.createCheckoutSession).toHaveBeenCalledTimes(1));
        const payload = api.createCheckoutSession.mock.calls[0][0];
        expect(payload).toEqual({
            service: 'SVC-001',
            tier: 'standard',
            name: 'Ada Lovelace',
            email: 'ada@example.com',
            requirements: 'Track 200 competitor prices every morning.',
            deadline: undefined,
        });
        expect(payload).not.toHaveProperty('price');
        expect(await screen.findByText('Order placed')).toBeInTheDocument();
    });

    it('offers sign-in when the email already has an account (409)', async () => {
        api.createCheckoutSession.mockRejectedValue(
            Object.assign(new Error('Conflict'), { status: 409, data: { detail: 'An account with this email exists.' } }),
        );
        const user = userEvent.setup();
        renderDialog();
        await fillBrief(user);
        await user.click(await screen.findByRole('button', { name: /pay .* securely/i }));

        expect(await screen.findByText('An account with this email exists.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Sign in to continue' })).toHaveAttribute(
            'href',
            `/admin/login?from=${encodeURIComponent('/services/price-monitor')}`,
        );
    });
});
