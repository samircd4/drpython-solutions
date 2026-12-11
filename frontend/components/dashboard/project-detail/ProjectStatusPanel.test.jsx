import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProjectStatusPanel from './ProjectStatusPanel';
import { api } from '@/lib/api';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({
    api: {
        approveSellerProject: vi.fn(),
        declineSellerProject: vi.fn(),
        acceptProjectDelivery: vi.fn(),
        updateClientProjectBrief: vi.fn(),
    },
}));

const base = {
    id: 'PRJ-0001',
    title: 'Price monitor',
    status: 'needs_approval',
    paid_amount: '125.00',
    assigned_to: 9,
    assigned_to_name: 'Sam Seller',
    client_name: 'Ada',
    service_title: 'Price monitoring',
    description: '',
    deadline: null,
};

function renderPanel(props) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <ProjectStatusPanel checkout={null} {...props} />
        </QueryClientProvider>,
    );
}

describe('ProjectStatusPanel', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Object.values(api).forEach((fn) => fn.mockResolvedValue({}));
    });

    it('shows nothing to staff or on an active project', () => {
        const { container, rerender } = renderPanel({ project: base, viewer: 'staff' });
        expect(container).toBeEmptyDOMElement();
        rerender(
            <QueryClientProvider client={new QueryClient()}>
                <ProjectStatusPanel project={{ ...base, status: 'active' }} viewer="client" checkout={null} />
            </QueryClientProvider>,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('asks the client for the brief after paying, and saves it', async () => {
        const user = userEvent.setup();
        renderPanel({ project: base, viewer: 'client', checkout: 'success' });
        expect(screen.getByRole('heading', { name: 'Payment received' })).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Save brief' }));
        expect(api.updateClientProjectBrief).not.toHaveBeenCalled();

        await user.type(screen.getByLabelText('Your requirements'), 'Track 200 competitor prices every morning.');
        await user.click(screen.getByRole('button', { name: 'Save brief' }));
        await waitFor(() =>
            expect(api.updateClientProjectBrief).toHaveBeenCalledWith('PRJ-0001', {
                description: 'Track 200 competitor prices every morning.',
                deadline: null,
            }),
        );
    });

    it('lets the seller approve, or decline with a reason', async () => {
        const user = userEvent.setup();
        renderPanel({ project: { ...base, description: 'Track prices' }, viewer: 'seller' });

        await user.click(screen.getByRole('button', { name: /approve order/i }));
        await waitFor(() => expect(api.approveSellerProject).toHaveBeenCalledWith('PRJ-0001'));

        await user.click(screen.getByRole('button', { name: 'Decline' }));
        await user.click(await screen.findByRole('button', { name: 'Decline order' }));
        expect(api.declineSellerProject).not.toHaveBeenCalled();
        await user.type(screen.getByLabelText('Reason'), 'Fully booked this month.');
        await user.click(screen.getByRole('button', { name: 'Decline order' }));
        await waitFor(() => expect(api.declineSellerProject).toHaveBeenCalledWith('PRJ-0001', 'Fully booked this month.'));
    });

    it('lets the client accept a delivered project', async () => {
        const user = userEvent.setup();
        renderPanel({ project: { ...base, status: 'delivered' }, viewer: 'client' });

        await user.click(screen.getByRole('button', { name: /accept delivery/i }));
        const buttons = await screen.findAllByRole('button', { name: /accept delivery/i });
        await user.click(buttons[buttons.length - 1]);
        await waitFor(() => expect(api.acceptProjectDelivery).toHaveBeenCalledWith('PRJ-0001'));
    });

    it('tells the seller a delivered project waits for the client', () => {
        renderPanel({ project: { ...base, status: 'delivered' }, viewer: 'seller' });
        expect(screen.getByText('Delivered: waiting for the client')).toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
});
