import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import BillingTab from './BillingTab';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({
    API_BASE_URL: 'http://test',
    api: {
        respondToProposal: vi.fn(),
        createClientInvoiceCheckout: vi.fn(),
        createSellerInvoiceItem: vi.fn(),
        sendExistingSellerInvoice: vi.fn(),
        updateSellerProposal: vi.fn(),
        sendExistingSellerProposal: vi.fn(),
    },
}));

const state = { role: 'buyer', data: {} };
vi.mock('@/hooks/useDashboard', () => ({
    default: () => ({ activeRole: state.role }),
    useDashboardData: () => state.data,
}));

const INVOICE = {
    id: 7,
    number: 'INV-0007',
    status: 'sent',
    currency: 'usd',
    amount_total_cents: 150000,
    issued_at: '2026-11-01T10:00:00Z',
    items: [{ id: 1, description: 'Build', quantity: 1, unit_amount_cents: 150000, amount_cents: 150000 }],
    _projectId: 'PRJ-1',
    _projectTitle: 'Scraper',
};
const PROPOSAL = {
    id: 3,
    title: 'Scraper proposal',
    body_md: 'Scope: **everything**',
    status: 'sent',
    amount_cents: 200000,
    sent_at: '2026-11-02T10:00:00Z',
    _projectId: 'PRJ-1',
    _projectTitle: 'Scraper',
};

function setup({ role = 'buyer', invoices = [INVOICE], proposals = [PROPOSAL], ...rest } = {}) {
    state.role = role;
    state.data = {
        invoices,
        proposals,
        billingLoading: false,
        billingError: null,
        refetchBilling: vi.fn(),
        pendingInvoiceCount: invoices.filter((i) => i.status !== 'paid').length,
        pendingProposalCount: proposals.filter((p) => p.status === 'sent').length,
        ...rest,
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(
        <QueryClientProvider client={client}>
            <BillingTab />
        </QueryClientProvider>,
    );
    return { user: userEvent.setup() };
}

const dialog = () => screen.getByRole('dialog');

describe('BillingTab (buyer)', () => {
    beforeEach(() => vi.clearAllMocks());

    it('lists invoices with Pay now and opens one in a dialog', async () => {
        const { user } = setup();
        expect(screen.getAllByRole('button', { name: /pay now/i }).length).toBeGreaterThan(0);
        await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
        expect(within(dialog()).getByText('Invoice INV-0007')).toBeInTheDocument();
        expect(within(dialog()).getByRole('button', { name: /pay usd 1,500.00/i })).toBeInTheDocument();
        // Buyers never get the seller "add a line" form.
        expect(within(dialog()).queryByRole('form', { name: /add a line/i })).toBeNull();
    });

    it('asks before declining a proposal, then sends reject', async () => {
        api.respondToProposal.mockResolvedValue({});
        const { user } = setup();
        expect(screen.getByText(/a proposal is waiting for your answer/i)).toBeInTheDocument();
        await user.click(screen.getByRole('tab', { name: /proposals/i }));
        await user.click(screen.getAllByRole('button', { name: 'Review' })[0]);
        await user.click(within(dialog()).getByRole('button', { name: /decline/i }));

        const confirm = screen.getByRole('alertdialog');
        expect(api.respondToProposal).not.toHaveBeenCalled();
        await user.click(within(confirm).getByRole('button', { name: /decline proposal/i }));
        await waitFor(() => expect(api.respondToProposal).toHaveBeenCalledWith('PRJ-1', 3, 'reject'));
    });

    it('accepts a sent proposal', async () => {
        api.respondToProposal.mockResolvedValue({});
        const { user } = setup();
        await user.click(screen.getByRole('tab', { name: /proposals/i }));
        await user.click(screen.getAllByRole('button', { name: 'Review' })[0]);
        await user.click(within(dialog()).getByRole('button', { name: /accept proposal/i }));
        await waitFor(() => expect(api.respondToProposal).toHaveBeenCalledWith('PRJ-1', 3, 'accept'));
    });

    it('shows a next step when there are no invoices', () => {
        setup({ invoices: [], proposals: [] });
        expect(screen.getByText('No invoices yet')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /go to projects/i })).toHaveAttribute('href', '/dashboard/projects');
    });

    it('shows a retry when billing fails to load', async () => {
        const { user } = setup({ billingError: new Error('Network down') });
        await user.click(screen.getByRole('button', { name: /retry/i }));
        expect(state.data.refetchBilling).toHaveBeenCalled();
    });
});

describe('BillingTab (seller)', () => {
    beforeEach(() => vi.clearAllMocks());

    it('has no Pay now or Accept, and adds a line in cents', async () => {
        api.createSellerInvoiceItem.mockResolvedValue({});
        const { user } = setup({ role: 'seller' });
        expect(screen.queryByRole('button', { name: /pay now/i })).toBeNull();

        await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
        const d = dialog();
        expect(within(d).queryByRole('button', { name: /pay/i })).toBeNull();
        // The print view is client-only, so sellers get no Print button.
        expect(screen.queryByRole('button', { name: /print/i })).toBeNull();
        await user.type(within(d).getByLabelText('Description'), 'Extra revision');
        await user.type(within(d).getByLabelText(/price/i), '150.50');
        await user.click(within(d).getByRole('button', { name: 'Add' }));

        await waitFor(() =>
            expect(api.createSellerInvoiceItem).toHaveBeenCalledWith('PRJ-1', 7, {
                description: 'Extra revision',
                quantity: 1,
                unit_amount_cents: 15050,
            }),
        );
    });

    it('validates the line before sending anything', async () => {
        const { user } = setup({ role: 'seller' });
        await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
        await user.click(within(dialog()).getByRole('button', { name: 'Add' }));
        expect(await within(dialog()).findByText('Describe the work.')).toBeInTheDocument();
        expect(api.createSellerInvoiceItem).not.toHaveBeenCalled();
    });

    it('edits a proposal and saves the budget as cents', async () => {
        api.updateSellerProposal.mockResolvedValue({});
        const { user } = setup({ role: 'seller' });
        await user.click(screen.getByRole('tab', { name: /proposals/i }));
        expect(screen.queryByRole('button', { name: 'Review' })).toBeNull();
        await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
        expect(within(dialog()).queryByRole('button', { name: /accept/i })).toBeNull();

        await user.click(within(dialog()).getByRole('button', { name: /edit/i }));
        const budget = within(dialog()).getByLabelText(/budget/i);
        expect(budget).toHaveValue(2000);
        await user.clear(budget);
        await user.type(budget, '2500');
        await user.click(within(dialog()).getByRole('button', { name: /save changes/i }));

        await waitFor(() =>
            expect(api.updateSellerProposal).toHaveBeenCalledWith('PRJ-1', 3, {
                title: 'Scraper proposal',
                body_md: 'Scope: **everything**',
                amount_cents: 250000,
            }),
        );
    });

    it('sends a draft invoice', async () => {
        api.sendExistingSellerInvoice.mockResolvedValue({});
        const { user } = setup({ role: 'seller', invoices: [{ ...INVOICE, status: 'draft' }] });
        await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
        await user.click(within(dialog()).getByRole('button', { name: /send to client/i }));
        await waitFor(() => expect(api.sendExistingSellerInvoice).toHaveBeenCalledWith('PRJ-1', 7));
    });
});
