import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import AdminBillingPage from './page';

vi.mock('@/lib/api', () => ({
    API_BASE_URL: 'http://api.test',
    api: {
        getAdminBillingStatsGlobal: vi.fn(),
        getAdminInvoicesGlobal: vi.fn(),
        getAdminProposalsGlobal: vi.fn(),
        getAdminPaymentsGlobal: vi.fn(),
        getAdminProjects: vi.fn(),
        markAdminInvoicePaidGlobal: vi.fn(),
        markAdminInvoiceUnpaidGlobal: vi.fn(),
        sendAdminInvoiceGlobal: vi.fn(),
        createAdminInvoiceGlobal: vi.fn(),
        createAdminInvoiceItemGlobal: vi.fn(),
        deleteAdminInvoiceItemGlobal: vi.fn(),
        deleteAdminInvoice: vi.fn(),
        sendAdminProposal: vi.fn(),
    },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const invoice = (over) => ({
    id: 11,
    number: 'INV-0011',
    project: 'PRJ-001',
    project_title: 'Batcave Telemetry',
    client_name: 'Bruce',
    amount_total_cents: 150000,
    status: 'sent',
    items: [{ id: 1, description: 'Build', quantity: 1, unit_amount_cents: 150000 }],
    ...over,
});

describe('admin billing', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getAdminBillingStatsGlobal.mockResolvedValue({
            total_collected_cents: 30000,
            total_outstanding_cents: 150000,
            total_pending_cents: 0,
        });
        api.getAdminInvoicesGlobal.mockResolvedValue([invoice()]);
        api.getAdminProposalsGlobal.mockResolvedValue([]);
        api.getAdminPaymentsGlobal.mockResolvedValue([]);
        api.getAdminProjects.mockResolvedValue([{ id: 'PRJ-001', title: 'Batcave Telemetry', client_name: 'Bruce' }]);
    });

    it('shows stats in dollars and marks an invoice paid from the row menu', async () => {
        api.markAdminInvoicePaidGlobal.mockResolvedValue({});
        renderAdmin(<AdminBillingPage />);
        expect(await screen.findByText('$300.00')).toBeInTheDocument();
        expect(await screen.findByText('INV-0011')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Actions for invoice INV-0011' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /mark paid/i }));
        await waitFor(() => expect(api.markAdminInvoicePaidGlobal).toHaveBeenCalledWith(11));
        await waitFor(() => expect(api.getAdminBillingStatsGlobal).toHaveBeenCalledTimes(2)); // stats refetched
    });

    it('validates and creates an invoice with line items in cents', async () => {
        api.createAdminInvoiceGlobal.mockResolvedValue({ id: 99, number: 'INV-0099' });
        api.createAdminInvoiceItemGlobal.mockResolvedValue({});
        const user = userEvent.setup();
        renderAdmin(<AdminBillingPage />);
        await user.click(await screen.findByRole('button', { name: /new invoice/i }));
        const dialog = await screen.findByRole('dialog');

        await user.click(within(dialog).getByRole('button', { name: /create draft/i }));
        expect(await within(dialog).findByText('Pick a project.')).toBeInTheDocument();
        expect(within(dialog).getByText('Describe the work.')).toBeInTheDocument();
        expect(api.createAdminInvoiceGlobal).not.toHaveBeenCalled();

        await user.click(within(dialog).getByRole('combobox'));
        await user.click(await screen.findByRole('option', { name: /Batcave Telemetry/ }));
        await user.type(within(dialog).getByLabelText('Description, line 1'), 'Scraper build');
        await user.clear(within(dialog).getByLabelText('Quantity, line 1'));
        await user.type(within(dialog).getByLabelText('Quantity, line 1'), '2');
        await user.type(within(dialog).getByLabelText('Unit price in dollars, line 1'), '150.50');
        expect(within(dialog).getByText('$301.00')).toBeInTheDocument(); // live total

        await user.click(within(dialog).getByRole('button', { name: /create draft/i }));
        await waitFor(() =>
            expect(api.createAdminInvoiceGlobal).toHaveBeenCalledWith({
                project: 'PRJ-001',
                currency: 'usd',
                due_date: null,
                notes: '',
            }),
        );
        expect(api.createAdminInvoiceItemGlobal).toHaveBeenCalledWith(99, {
            description: 'Scraper build',
            quantity: 2,
            unit_amount_cents: 15050,
        });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('deletes through the confirmation using the project route', async () => {
        api.deleteAdminInvoice.mockResolvedValue({});
        renderAdmin(<AdminBillingPage />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for invoice INV-0011' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /delete/i }));
        const confirm = await screen.findByRole('alertdialog');
        expect(within(confirm).getByText(/\$1,500\.00/)).toBeInTheDocument();
        await userEvent.click(within(confirm).getByRole('button', { name: 'Delete invoice' }));
        await waitFor(() => expect(api.deleteAdminInvoice).toHaveBeenCalledWith('PRJ-001', 11));
    });

    it('lets a draft’s line items be removed in the invoice sheet', async () => {
        api.getAdminInvoicesGlobal.mockResolvedValue([invoice({ status: 'draft' })]);
        api.deleteAdminInvoiceItemGlobal.mockResolvedValue({});
        renderAdmin(<AdminBillingPage />);
        await userEvent.click(await screen.findByRole('button', { name: 'INV-0011' }));
        const sheet = await screen.findByRole('dialog');
        await userEvent.click(within(sheet).getByRole('button', { name: 'Remove Build' }));
        await waitFor(() => expect(api.deleteAdminInvoiceItemGlobal).toHaveBeenCalledWith(11, 1));
        expect(within(sheet).getByRole('button', { name: /send to client/i })).toBeInTheDocument();
    });
});
