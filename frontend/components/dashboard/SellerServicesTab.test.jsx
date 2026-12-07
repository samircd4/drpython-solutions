import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import SellerServicesTab from './SellerServicesTab';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({ api: { getSellerServices: vi.fn(), deleteSellerService: vi.fn() } }));

const SERVICES = [
    { id: 1, title: 'Scraper build', slug: 'scraper-build', description: 'Fast scrapers', category: 'Scraping', price: 299, rating: 4.8, reviews_count: 3, approval_status: 'approved', is_published: true },
    { id: 2, title: 'API sync', description: 'Glue', category: 'APIs', price: 0, approval_status: 'rejected', review_note: 'Add pricing', is_published: false },
];

function setup() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={qc}>
            <SellerServicesTab />
        </QueryClientProvider>,
    );
}

describe('SellerServicesTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getSellerServices.mockResolvedValue(SERVICES);
    });

    it('lists services with their status and the reviewer note', async () => {
        setup();
        expect(await screen.findByRole('link', { name: 'Scraper build' })).toHaveAttribute('href', '/dashboard/services/1/edit');
        expect(screen.getAllByText('Published').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Changes requested').length).toBeGreaterThan(0);
        expect(screen.getByText('Add pricing')).toBeInTheDocument();
    });

    it('deletes a service only after confirming', async () => {
        api.deleteSellerService.mockResolvedValue({});
        setup();
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for API sync' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
        expect(api.deleteSellerService).not.toHaveBeenCalled();
        await userEvent.click(await screen.findByRole('button', { name: 'Delete service' }));
        await waitFor(() => expect(api.deleteSellerService).toHaveBeenCalledWith(2));
    });

    it('shows the empty state with a link to create a service', async () => {
        api.getSellerServices.mockResolvedValue([]);
        setup();
        expect(await screen.findByText('No services yet')).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /new service/i })[0]).toHaveAttribute('href', '/dashboard/services/new');
    });
});
