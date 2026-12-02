import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { renderAdmin } from '@/test/admin-utils';
import AdminServicesPage from './page';

vi.mock('@/lib/api', () => ({
    api: { getAdminServices: vi.fn(), updateAdminService: vi.fn(), deleteAdminService: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const svc = { id: 7, title: 'Web Scraping', description: 'Daily data', category_name: 'Data', is_published: false, tiers: { basic: { price: 150 } } };

describe('admin services', () => {
    beforeEach(() => vi.clearAllMocks());

    it('publishes optimistically', async () => {
        api.getAdminServices.mockResolvedValueOnce([svc]).mockResolvedValue([{ ...svc, is_published: true }]);
        let resolve;
        api.updateAdminService.mockReturnValue(new Promise((r) => (resolve = r)));
        renderAdmin(<AdminServicesPage />);
        const sw = await screen.findByRole('switch', { name: 'Published: Web Scraping' });
        expect(sw).not.toBeChecked();
        await userEvent.click(sw);
        expect(sw).toBeChecked(); // before the server answers
        expect(api.updateAdminService).toHaveBeenCalledWith(7, { is_published: true });
        resolve({});
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Service published'));
    });

    it('rolls back when the server refuses', async () => {
        api.getAdminServices.mockResolvedValue([svc]);
        api.updateAdminService.mockRejectedValue(new Error('Forbidden'));
        renderAdmin(<AdminServicesPage />);
        const sw = await screen.findByRole('switch', { name: 'Published: Web Scraping' });
        await userEvent.click(sw);
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Forbidden'));
        expect(sw).not.toBeChecked();
    });

    it('links New service to the editor', async () => {
        api.getAdminServices.mockResolvedValue([]);
        renderAdmin(<AdminServicesPage />);
        expect(await screen.findByText('No services yet')).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /new service/i })[0]).toHaveAttribute('href', '/admin/services/new');
    });
});
