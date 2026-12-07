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
        getSellerTags: vi.fn(),
        createSellerBlog: vi.fn(),
        updateSellerBlog: vi.fn(),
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

    it('blog: suggests existing tags, sends new names as tags through the seller endpoint', async () => {
        api.getSellerTags.mockResolvedValue([{ id: 1, name: 'Django' }]);
        api.createSellerBlog.mockResolvedValue({ id: 'BLG-010' });
        const user = userEvent.setup();
        renderAdmin(<CmsEditor kind="blog" scope="seller" entry={null} />);
        expect(screen.getByRole('link', { name: 'My articles' })).toHaveAttribute('href', '/dashboard/blog');

        await user.type(screen.getByLabelText('Title'), 'Scaling Celery');
        await user.type(screen.getByLabelText('Content (Markdown)'), 'Body');
        await user.click(screen.getByRole('combobox', { name: 'Tags' }));
        await user.click(await screen.findByRole('option', { name: 'Django' }));
        await user.type(await screen.findByPlaceholderText(/search or create/i), 'Celery');
        await user.click(await screen.findByRole('option', { name: /create .celery./i }));
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: /create article/i }));

        await waitFor(() => expect(api.createSellerBlog).toHaveBeenCalled());
        const body = api.createSellerBlog.mock.calls[0][0];
        expect(body).toMatchObject({ title: 'Scaling Celery', published: false });
        expect([...body.tags].sort()).toEqual(['Celery', 'Django']);
        expect(api.getAdminTags).not.toHaveBeenCalled();
        expect(api.createAdminTag).not.toHaveBeenCalled();
        await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/blog'));
    });

    it('blog: refuses more than 10 tags before calling the API', async () => {
        api.getSellerTags.mockResolvedValue([]);
        const user = userEvent.setup();
        const entry = {
            id: 'BLG-011',
            title: 'Tag heavy',
            slug: 'tag-heavy',
            content_markdown: 'Body',
            tags: Array.from({ length: 11 }, (_, i) => ({ id: i, name: `t${i}` })),
            published: false,
        };
        renderAdmin(<CmsEditor kind="blog" scope="seller" entry={entry} />);
        await user.click(screen.getByRole('button', { name: 'Save changes' }));
        expect(await screen.findByText('Add at most 10 tags.')).toBeInTheDocument();
        expect(api.updateSellerBlog).not.toHaveBeenCalled();
    });

    it('blog: shows a nested tag error from the API on the field', async () => {
        api.getSellerTags.mockResolvedValue([]);
        api.updateSellerBlog.mockRejectedValue({ status: 400, data: { tags: { 0: ['Ensure this field has no more than 50 characters.'] } } });
        const user = userEvent.setup();
        const entry = { id: 'BLG-012', title: 'Post', slug: 'post', content_markdown: 'Body', tags: [{ id: 1, name: 'Django' }], published: true };
        renderAdmin(<CmsEditor kind="blog" scope="seller" entry={entry} />);
        await user.click(screen.getByRole('button', { name: 'Save changes' }));
        expect(await screen.findByText('Ensure this field has no more than 50 characters.')).toBeInTheDocument();
    });
});
