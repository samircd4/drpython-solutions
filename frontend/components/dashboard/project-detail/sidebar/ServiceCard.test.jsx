import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import ServiceCard from './ServiceCard';

vi.mock('@/lib/api', () => ({ api: { getAdminServices: vi.fn(), updateAdminProject: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const project = { id: 'PRJ-1', title: 'Scraper', service: null, service_title: null };

describe('ServiceCard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getAdminServices.mockResolvedValue([
            { id: 'SVC-1', title: 'Web scraping' },
            { id: 'SVC-2', title: 'Django API' },
        ]);
        api.updateAdminProject.mockResolvedValue({});
    });

    it('is read-only for buyers', () => {
        renderAdmin(<ServiceCard project={{ ...project, service_title: 'Web scraping' }} viewer="client" />);
        expect(screen.getByText('Web scraping')).toBeInTheDocument();
        expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
        expect(api.getAdminServices).not.toHaveBeenCalled();
    });

    it('lets staff search and pick a service', async () => {
        renderAdmin(<ServiceCard project={project} viewer="staff" />);
        await userEvent.click(screen.getByRole('combobox', { name: 'Service' }));
        await userEvent.type(await screen.findByPlaceholderText('Search by title or ID…'), 'django');
        expect(screen.queryByText('Web scraping')).not.toBeInTheDocument();
        await userEvent.click(await screen.findByText('Django API'));
        await waitFor(() => expect(api.updateAdminProject).toHaveBeenCalledWith('PRJ-1', { service: 'SVC-2' }));
    });

    it('clears the service with "Custom project"', async () => {
        renderAdmin(<ServiceCard project={{ ...project, service: 'SVC-1', service_title: 'Web scraping' }} viewer="staff" />);
        await userEvent.click(screen.getByRole('combobox', { name: 'Service' }));
        await userEvent.click(await screen.findByRole('option', { name: 'Custom project' }));
        await waitFor(() => expect(api.updateAdminProject).toHaveBeenCalledWith('PRJ-1', { service: null }));
    });
});
