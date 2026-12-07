import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import SellersPage from './page';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({ api: { getAdminSellers: vi.fn(), updateAdminSeller: vi.fn() } }));

const base = {
    title_headline: '', bio: '', skills: [], languages: [], seller_level: 'Level 1 Seller',
    hourly_rate: '40.00', rating: 0, reviews_count: 0, status: 'active', hidden_by_staff: false,
};
const SELLERS = [
    { ...base, id: 'SLR-001', name: 'Ada Lovelace', slug: 'ada', is_public: true, rating: 4.8, reviews_count: 3 },
    { ...base, id: 'SLR-002', name: 'Bob Builder', slug: 'bob', is_public: false },
    { ...base, id: 'SLR-003', name: 'Cy Hidden', slug: 'cy', is_public: true, hidden_by_staff: true },
];

describe('admin sellers', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getAdminSellers.mockResolvedValue(SELLERS);
        api.updateAdminSeller.mockResolvedValue({});
    });

    it('shows each profile state', async () => {
        renderAdmin(<SellersPage />);
        const row = (name) => screen.getByText(name).closest('tr');
        await screen.findByText('Ada Lovelace');
        expect(within(row('Ada Lovelace')).getByText('Public')).toBeInTheDocument();
        expect(within(row('Ada Lovelace')).getByText('4.8')).toBeInTheDocument();
        expect(within(row('Bob Builder')).getByText('Private')).toBeInTheDocument();
        expect(within(row('Cy Hidden')).getByText('Hidden by staff')).toBeInTheDocument();
    });

    it('hides a profile only after confirming, and restores without asking', async () => {
        renderAdmin(<SellersPage />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for Ada Lovelace' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /hide profile/i }));
        expect(api.updateAdminSeller).not.toHaveBeenCalled();
        await userEvent.click(await screen.findByRole('button', { name: 'Hide profile' }));
        await waitFor(() => expect(api.updateAdminSeller).toHaveBeenCalledWith('SLR-001', { hidden_by_staff: true }));

        await userEvent.click(screen.getByRole('button', { name: 'Actions for Cy Hidden' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /restore profile/i }));
        await waitFor(() => expect(api.updateAdminSeller).toHaveBeenCalledWith('SLR-003', { hidden_by_staff: false }));
    });

    it('edits staff fields in the sheet and sends only changes', async () => {
        renderAdmin(<SellersPage />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for Bob Builder' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /edit profile/i }));
        const sheet = await screen.findByRole('dialog');
        const level = within(sheet).getByRole('textbox', { name: 'Level' });
        await userEvent.clear(level);
        await userEvent.type(level, 'Top Rated');
        await userEvent.click(within(sheet).getByRole('button', { name: 'Save seller' }));
        await waitFor(() => expect(api.updateAdminSeller).toHaveBeenCalledWith('SLR-002', { seller_level: 'Top Rated' }));
    });
});
