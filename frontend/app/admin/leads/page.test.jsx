import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import LeadsPage from './page';

vi.mock('@/lib/api', () => ({ api: { getAdminLeads: vi.fn(), updateLeadStatus: vi.fn(), convertLead: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const lead = (over) => ({
    id: 'LDR-0001',
    client_name: 'Ada Lovelace',
    client_email: 'ada@example.test',
    title: 'Web scraping',
    estimated_budget: '$1k–5k',
    description: 'Scrape 3 sites daily.',
    status: 'New',
    created_at: new Date().toISOString(),
    ...over,
});

describe('admin leads', () => {
    beforeEach(() => vi.clearAllMocks());

    it('lists leads and filters by search', async () => {
        api.getAdminLeads.mockResolvedValue([lead(), lead({ id: 'LDR-0002', client_name: 'Grace Hopper', status: 'Converted' })]);
        renderAdmin(<LeadsPage />);
        expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
        await userEvent.type(screen.getByRole('searchbox'), 'grace');
        expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();
        expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    });

    it('opens a lead and converts it to a project', async () => {
        api.getAdminLeads.mockResolvedValue([lead()]);
        api.convertLead.mockResolvedValue({ project_id: 'PRJ-009' });
        renderAdmin(<LeadsPage />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for lead LDR-0001' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /view details/i }));
        const sheet = await screen.findByRole('dialog');
        expect(within(sheet).getByText('Scrape 3 sites daily.')).toBeInTheDocument();
        await userEvent.click(within(sheet).getByRole('button', { name: /convert to project/i }));
        await waitFor(() => expect(api.convertLead).toHaveBeenCalledWith('LDR-0001'));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(api.getAdminLeads).toHaveBeenCalledTimes(2); // list refetched
    });

    it('shows the error state with Retry', async () => {
        api.getAdminLeads.mockRejectedValue(new Error('Boom'));
        renderAdmin(<LeadsPage />);
        expect(await screen.findByText('Boom')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });
});
