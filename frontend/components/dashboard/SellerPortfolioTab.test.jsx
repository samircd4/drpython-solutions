import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import SellerPortfolioTab from './SellerPortfolioTab';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({
    api: { getSellerPortfolio: vi.fn(), deleteSellerPortfolio: vi.fn(), updateSellerPortfolio: vi.fn() },
}));

const ITEMS = [
    { id: 'PF-001', title: 'Lead Scraper', slug: 'lead-scraper', category: 'web_scraping', technologies: ['Scrapy'], is_published: true, created_at: '2026-11-01T10:00:00Z' },
    { id: 'PF-002', title: 'ETL draft', slug: 'etl-draft', category: 'data_pipeline', technologies: [], is_published: false, created_at: '2026-11-02T10:00:00Z' },
];

describe('SellerPortfolioTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getSellerPortfolio.mockResolvedValue(ITEMS);
    });

    it('lists own case studies with seller edit links and technologies', async () => {
        renderAdmin(<SellerPortfolioTab />);
        expect(await screen.findByRole('link', { name: 'Lead Scraper' })).toHaveAttribute('href', '/dashboard/portfolio/PF-001/edit');
        expect(screen.getByText('Scrapy')).toBeInTheDocument();
        expect(screen.getByRole('columnheader', { name: 'Technologies' })).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /new case study/i })[0]).toHaveAttribute('href', '/dashboard/portfolio/new');
    });

    it('publishes from the table through the seller endpoint', async () => {
        api.updateSellerPortfolio.mockResolvedValue({});
        renderAdmin(<SellerPortfolioTab />);
        await userEvent.click(await screen.findByRole('switch', { name: 'Published: ETL draft' }));
        await waitFor(() => expect(api.updateSellerPortfolio).toHaveBeenCalledWith('PF-002', { is_published: true }));
    });

    it('deletes only after confirming', async () => {
        api.deleteSellerPortfolio.mockResolvedValue({});
        renderAdmin(<SellerPortfolioTab />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for ETL draft' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
        expect(api.deleteSellerPortfolio).not.toHaveBeenCalled();
        await userEvent.click(await screen.findByRole('button', { name: 'Delete case study' }));
        await waitFor(() => expect(api.deleteSellerPortfolio).toHaveBeenCalledWith('PF-002'));
    });
});
