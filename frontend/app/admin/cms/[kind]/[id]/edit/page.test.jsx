import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import AdminCmsEditPage from './page';

let params = {};
vi.mock('next/navigation', () => ({ useParams: () => params, useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/api', () => ({
    api: { getAdminPortfolioItem: vi.fn(), getAdminBlogPost: vi.fn(), getAdminTags: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('CMS edit page', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getAdminTags.mockResolvedValue([]);
    });

    it('loads the entry into the editor', async () => {
        params = { kind: 'portfolio', id: 'PF-001' };
        api.getAdminPortfolioItem.mockResolvedValue({
            id: 'PF-001',
            title: 'Price Scraper',
            slug: 'price-scraper',
            category: 'ecommerce',
            content_markdown: 'Body',
            tags: [],
            is_published: false,
        });
        renderAdmin(<AdminCmsEditPage />);
        expect(await screen.findByRole('heading', { name: 'Price Scraper' })).toBeInTheDocument();
        expect(api.getAdminPortfolioItem).toHaveBeenCalledWith('PF-001');
        expect(screen.getByLabelText('Slug')).toHaveValue('price-scraper');
        expect(screen.getByRole('link', { name: 'Portfolio' })).toHaveAttribute('href', '/admin/cms');
    });

    it('shows not found for a missing entry', async () => {
        params = { kind: 'blog', id: 'BLG-404' };
        api.getAdminBlogPost.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
        renderAdmin(<AdminCmsEditPage />);
        expect(await screen.findByText("This entry doesn't exist")).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /back to content/i })).toHaveAttribute('href', '/admin/cms?tab=journal');
    });

    it('shows not found for an unknown content type without calling the API', () => {
        params = { kind: 'pages', id: 'X' };
        renderAdmin(<AdminCmsEditPage />);
        expect(screen.getByText("This entry doesn't exist")).toBeInTheDocument();
        expect(api.getAdminPortfolioItem).not.toHaveBeenCalled();
        expect(api.getAdminBlogPost).not.toHaveBeenCalled();
    });
});
