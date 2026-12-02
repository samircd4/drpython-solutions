import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import ClientsPage from './page';

vi.mock('@/lib/api', () => ({ api: { getAdminClients: vi.fn(), getAdminProjects: vi.fn() } }));

describe('admin clients', () => {
    it('shows totals and the client’s projects in the detail sheet', async () => {
        api.getAdminClients.mockResolvedValue([
            { id: 'CLT-001', full_name: 'Bruce Wayne', company_name: 'Wayne Ent.', lifetime_value: '1200.00', email: 'b@w.test' },
            { id: 'CLT-002', full_name: 'Clark Kent', lifetime_value: '0' },
        ]);
        api.getAdminProjects.mockResolvedValue([{ id: 'PRJ-001', title: 'Batcave Telemetry', value: 5000, stage: 'Build' }]);
        renderAdmin(<ClientsPage />);
        expect(await screen.findByText('Bruce Wayne')).toBeInTheDocument();
        expect(screen.getAllByText('$1,200')).toHaveLength(2); // row + lifetime revenue card

        await userEvent.click(screen.getByRole('button', { name: 'Actions for Bruce Wayne' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /view details/i }));
        const sheet = await screen.findByRole('dialog');
        const link = await within(sheet).findByRole('link', { name: /Batcave Telemetry/ });
        expect(link).toHaveAttribute('href', '/admin/projects/PRJ-001');
        expect(api.getAdminProjects).toHaveBeenCalledWith({ client: 'CLT-001' });
    });
});
