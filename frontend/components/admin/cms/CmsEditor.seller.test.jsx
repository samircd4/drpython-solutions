import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import CmsEditor from './CmsEditor';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/api', () => ({
    api: {
        getAdminTags: vi.fn(),
        createAdminTag: vi.fn(),
        createSellerPortfolio: vi.fn(),
        updateSellerPortfolio: vi.fn(),
        uploadSellerServiceImage: vi.fn(),
    },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('CMS editor in seller scope', () => {
    beforeEach(() => vi.clearAllMocks());

    it('creates through the seller endpoint and saves the list as technologies, never touching staff tags', async () => {
        api.createSellerPortfolio.mockResolvedValue({ id: 'PF-010' });
        const user = userEvent.setup();
        renderAdmin(<CmsEditor kind="portfolio" scope="seller" entry={null} />);
        expect(screen.getByRole('link', { name: 'My portfolio' })).toHaveAttribute('href', '/dashboard/portfolio');

        await user.type(screen.getByLabelText('Title'), 'Hotel Rates Crawler');
        await user.type(screen.getByLabelText('Content (Markdown)'), 'The story');
        await user.click(screen.getByRole('combobox', { name: 'Technologies' }));
        await user.type(await screen.findByPlaceholderText(/search or create/i), 'Scrapy');
        await user.click(await screen.findByRole('option', { name: /create .scrapy./i }));
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: /create case study/i }));

        await waitFor(() => expect(api.createSellerPortfolio).toHaveBeenCalled());
        const body = api.createSellerPortfolio.mock.calls[0][0];
        expect(body).toMatchObject({ title: 'Hotel Rates Crawler', technologies: ['Scrapy'] });
        expect(body).not.toHaveProperty('tags');
        expect(api.getAdminTags).not.toHaveBeenCalled();
        expect(api.createAdminTag).not.toHaveBeenCalled();
        await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/portfolio'));
    });

    it('loads an existing entry with its technologies and patches it', async () => {
        api.updateSellerPortfolio.mockResolvedValue({ id: 'PF-011' });
        const user = userEvent.setup();
        const entry = {
            id: 'PF-011',
            title: 'Lead Scraper',
            slug: 'lead-scraper',
            category: 'web_scraping',
            content_markdown: 'Body',
            technologies: ['Python', 'Playwright'],
            tags: [],
            is_published: false,
        };
        renderAdmin(<CmsEditor kind="portfolio" scope="seller" entry={entry} />);
        expect(screen.getByText('Python')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Save changes' }));
        await waitFor(() =>
            expect(api.updateSellerPortfolio).toHaveBeenCalledWith(
                'PF-011',
                expect.objectContaining({ slug: 'lead-scraper', technologies: ['Python', 'Playwright'] }),
            ),
        );
    });
});
