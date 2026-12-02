import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import CmsEditor from './CmsEditor';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/api', () => ({
    api: {
        getAdminTags: vi.fn(),
        createAdminTag: vi.fn(),
        createAdminPortfolioItem: vi.fn(),
        updateAdminPortfolioItem: vi.fn(),
        createAdminBlogPost: vi.fn(),
        updateAdminBlogPost: vi.fn(),
        uploadCMSImage: vi.fn(),
    },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const post = {
    id: 'BLG-001',
    title: 'Async Django',
    slug: 'async-django',
    content_markdown: 'Body',
    tags: [{ id: 1, name: 'Python' }],
    published: false,
};

describe('CMS editor page', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getAdminTags.mockResolvedValue([{ id: 1, name: 'Python' }]);
    });

    it('validates a new case study, then creates it with a generated slug and new tags', async () => {
        api.createAdminTag.mockResolvedValue({ id: 2, name: 'Playwright' });
        api.createAdminPortfolioItem.mockResolvedValue({ id: 'PF-002' });
        const user = userEvent.setup();
        renderAdmin(<CmsEditor kind="portfolio" entry={null} />);
        expect(screen.getByRole('heading', { name: 'New case study' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/admin/cms');

        await user.click(screen.getByRole('button', { name: /create case study/i }));
        expect(await screen.findByText('Add a title.')).toBeInTheDocument();
        expect(screen.getByText('Write the content first.')).toBeInTheDocument();
        expect(api.createAdminPortfolioItem).not.toHaveBeenCalled();

        await user.type(screen.getByLabelText('Title'), 'Hotel Rates Crawler');
        expect(screen.getByLabelText('Slug')).toHaveValue('hotel-rates-crawler');
        await user.type(screen.getByLabelText('Content (Markdown)'), 'The story');
        await user.click(screen.getByRole('combobox', { name: 'Tags' }));
        await user.type(await screen.findByPlaceholderText(/search or create a tag/i), 'Playwright');
        await user.click(await screen.findByRole('option', { name: /create .playwright./i }));
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: /create case study/i }));

        await waitFor(() => expect(api.createAdminTag).toHaveBeenCalledWith('Playwright'));
        await waitFor(() =>
            expect(api.createAdminPortfolioItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: 'Hotel Rates Crawler',
                    slug: 'hotel-rates-crawler',
                    content_markdown: 'The story',
                    category: 'web_scraping',
                    tags: ['Playwright'],
                    is_published: true,
                    live_url: null,
                }),
            ),
        );
        await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/cms'));
        expect(toast.success).toHaveBeenCalledWith('Case study created');
    });

    it('edits a post, keeps its slug, shows server field errors and returns to the Journal tab', async () => {
        api.updateAdminBlogPost.mockRejectedValueOnce(
            Object.assign(new Error('Bad request'), { data: { slug: ['blog post with this slug already exists.'] } }),
        );
        api.updateAdminBlogPost.mockResolvedValueOnce(post);
        const user = userEvent.setup();
        renderAdmin(<CmsEditor kind="blog" entry={post} />);
        expect(screen.getByRole('heading', { name: 'Async Django' })).toBeInTheDocument();
        const title = screen.getByLabelText('Title');
        await user.clear(title);
        await user.type(title, 'Async Django, revisited');
        expect(screen.getByLabelText('Slug')).toHaveValue('async-django'); // not regenerated on edit

        await user.click(screen.getByRole('button', { name: /save changes/i }));
        expect(await screen.findByText('blog post with this slug already exists.')).toBeInTheDocument();
        expect(api.updateAdminBlogPost).toHaveBeenCalledWith(
            'BLG-001',
            expect.objectContaining({ title: 'Async Django, revisited', slug: 'async-django', published: false, tags: ['Python'] }),
        );
        expect(push).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: /save changes/i }));
        await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/cms?tab=journal'));
        expect(toast.success).toHaveBeenCalledWith('Post saved');
    });

    it('shows a page-level error when the failure has no field details', async () => {
        api.updateAdminBlogPost.mockRejectedValueOnce(new Error('Server down'));
        const user = userEvent.setup();
        renderAdmin(<CmsEditor kind="blog" entry={post} />);
        await user.click(screen.getByRole('button', { name: /save changes/i }));
        expect(await screen.findByText('Server down')).toBeInTheDocument();
    });

    it('sends the cover and gallery, and inserts a gallery image at the caret', async () => {
        api.updateAdminBlogPost.mockResolvedValue(post);
        const entry = {
            ...post,
            content_markdown: 'Intro\n\nOutro',
            cover_image_url: 'https://cdn.test/cover.png',
            gallery: ['https://cdn.test/g1.png'],
        };
        const user = userEvent.setup();
        renderAdmin(<CmsEditor kind="blog" entry={entry} />);
        const body = screen.getByLabelText('Content (Markdown)');
        // Caret after "Intro"; clicking the gallery menu blurs the body, which records it.
        body.focus();
        body.setSelectionRange(5, 5);

        await user.click(screen.getByRole('button', { name: 'Actions for Gallery image 1' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Insert into content' }));
        // Lands in its own paragraph, reusing the blank line that was there.
        expect(body).toHaveValue('Intro\n\n![Async Django](https://cdn.test/g1.png)\n\nOutro');

        await user.click(screen.getByRole('button', { name: /save changes/i }));
        await waitFor(() =>
            expect(api.updateAdminBlogPost).toHaveBeenCalledWith(
                'BLG-001',
                expect.objectContaining({
                    cover_image_url: 'https://cdn.test/cover.png',
                    gallery: ['https://cdn.test/g1.png'],
                }),
            ),
        );
    });

    it('previews the Markdown body', async () => {
        const user = userEvent.setup();
        renderAdmin(<CmsEditor kind="blog" entry={{ ...post, content_markdown: '## Section\n\n<b>raw</b>' }} />);
        await user.click(screen.getByRole('tab', { name: 'Preview' }));
        expect(await screen.findByRole('heading', { name: 'Section' })).toBeInTheDocument();
        expect(document.querySelector('b')).toBeNull(); // raw HTML is not rendered
    });
});
