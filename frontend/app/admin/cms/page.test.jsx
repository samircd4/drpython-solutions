import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import AdminCmsPage from './page';

let search = new URLSearchParams();
vi.mock('next/navigation', () => ({ useSearchParams: () => search }));
vi.mock('@/lib/api', () => ({
    api: {
        getAdminPortfolioItems: vi.fn(),
        getAdminBlogPosts: vi.fn(),
        updateAdminPortfolioItem: vi.fn(),
        deleteAdminPortfolioItem: vi.fn(),
        updateAdminBlogPost: vi.fn(),
        deleteAdminBlogPost: vi.fn(),
        getAdminBlogComments: vi.fn(),
        updateAdminComment: vi.fn(),
        deleteAdminComment: vi.fn(),
        getAdminTags: vi.fn(),
        updateAdminTag: vi.fn(),
        mergeAdminTag: vi.fn(),
        deleteAdminTag: vi.fn(),
    },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const caseStudy = (over) => ({
    id: 'PF-001',
    title: 'Price Scraper',
    slug: 'price-scraper',
    category: 'web_scraping',
    cover_image_url: '',
    tags: [{ id: 1, name: 'Python' }],
    is_published: true,
    created_at: '2026-11-01T10:00:00Z',
    ...over,
});

const post = (over) => ({
    id: 'BLG-001',
    title: 'Async Django',
    slug: 'async-django',
    tags: [],
    published: false,
    published_at: null,
    created_at: '2026-11-02T10:00:00Z',
    ...over,
});

describe('admin CMS list', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        search = new URLSearchParams();
        api.getAdminPortfolioItems.mockResolvedValue([caseStudy()]);
        api.getAdminBlogPosts.mockResolvedValue([post()]);
    });

    it('lists case studies with links to the new and edit pages', async () => {
        renderAdmin(<AdminCmsPage />);
        const title = await screen.findByRole('link', { name: 'Price Scraper' });
        expect(title).toHaveAttribute('href', '/admin/cms/portfolio/PF-001/edit');
        expect(screen.getByRole('link', { name: /new case study/i })).toHaveAttribute('href', '/admin/cms/portfolio/new');
        expect(screen.getByText('Python')).toBeInTheDocument();
    });

    it('opens the Journal tab from ?tab=journal', async () => {
        search = new URLSearchParams('tab=journal');
        renderAdmin(<AdminCmsPage />);
        expect(await screen.findByRole('link', { name: 'Async Django' })).toHaveAttribute(
            'href',
            '/admin/cms/blog/BLG-001/edit',
        );
        expect(screen.getByRole('link', { name: /new post/i })).toHaveAttribute('href', '/admin/cms/blog/new');
    });

    it('publishes a post from the table and rolls back when that fails', async () => {
        search = new URLSearchParams('tab=journal');
        api.updateAdminBlogPost.mockRejectedValueOnce(new Error('Server down'));
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        const toggle = await screen.findByRole('switch', { name: 'Published: Async Django' });
        expect(toggle).not.toBeChecked();
        await user.click(toggle);
        expect(api.updateAdminBlogPost).toHaveBeenCalledWith('BLG-001', { published: true });
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Server down'));
        await waitFor(() => expect(screen.getByRole('switch', { name: 'Published: Async Django' })).not.toBeChecked());
    });

    it('deletes a case study after confirming', async () => {
        api.deleteAdminPortfolioItem.mockResolvedValue(null);
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        await user.click(await screen.findByRole('button', { name: 'Actions for Price Scraper' }));
        await user.click(await screen.findByRole('menuitem', { name: /delete/i }));
        const confirm = await screen.findByRole('alertdialog');
        expect(within(confirm).getByText(/"Price Scraper" is removed/)).toBeInTheDocument();
        await user.click(within(confirm).getByRole('button', { name: /delete case study/i }));
        await waitFor(() => expect(api.deleteAdminPortfolioItem).toHaveBeenCalledWith('PF-001'));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
        expect(api.getAdminPortfolioItems).toHaveBeenCalledTimes(2); // list refetched
    });

    it('shows an error with Retry when the list fails to load', async () => {
        api.getAdminPortfolioItems.mockRejectedValueOnce(new Error('Boom'));
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        expect(await screen.findByText('Could not load case studies')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /retry/i }));
        expect(await screen.findByRole('link', { name: 'Price Scraper' })).toBeInTheDocument();
    });
});

describe('admin CMS journal stats and comments', () => {
    const comment = (over) => ({
        id: 1,
        post: 'BLG-001',
        parent: null,
        author_name: 'Ann',
        author_email: 'ann@x.com',
        content: 'Nice post',
        is_approved: true,
        created_at: '2026-11-03T10:00:00Z',
        ...over,
    });

    beforeEach(() => {
        vi.clearAllMocks();
        search = new URLSearchParams('tab=journal');
        api.getAdminPortfolioItems.mockResolvedValue([]);
        api.getAdminBlogPosts.mockResolvedValue([
            post({ views_count: 1200, likes_count: 7, comments_total: 2, comments_hidden: 1 }),
        ]);
        api.getAdminBlogComments.mockResolvedValue([
            comment(),
            comment({ id: 2, parent: 1, author_name: 'Bob', content: 'Agreed', is_approved: false, created_at: '2026-11-04T10:00:00Z' }),
        ]);
    });

    it('shows views, likes and comment counts', async () => {
        renderAdmin(<AdminCmsPage />);
        expect(await screen.findByText('1,200')).toBeInTheDocument();
        expect(screen.getByText('7')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /2 comments, 1 hidden on Async Django/i })).toBeInTheDocument();
    });

    it('hides a comment, rolling back when the server refuses', async () => {
        api.updateAdminComment.mockRejectedValueOnce(new Error('Nope'));
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        await user.click(await screen.findByRole('button', { name: /2 comments, 1 hidden/i }));
        const sheet = await screen.findByRole('dialog');
        const list = await within(sheet).findByRole('list', { name: 'Comments' });
        const [first, reply] = within(list).getAllByRole('listitem');
        expect(within(first).getByText('Nice post')).toBeInTheDocument();
        expect(within(reply).getByText('Hidden')).toBeInTheDocument(); // reply follows its parent

        await user.click(within(first).getByRole('button', { name: 'Hide' }));
        expect(api.updateAdminComment).toHaveBeenCalledWith(1, { is_approved: false });
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Nope'));
        await waitFor(() => expect(within(first).getByRole('button', { name: 'Hide' })).toBeInTheDocument());
    });

    it('deletes a comment after confirming', async () => {
        api.deleteAdminComment.mockResolvedValue(null);
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        await user.click(await screen.findByRole('button', { name: 'Actions for Async Django' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Comments' }));
        const sheet = await screen.findByRole('dialog');
        const [first] = within(await within(sheet).findByRole('list', { name: 'Comments' })).getAllByRole('listitem');
        await user.click(within(first).getByRole('button', { name: 'Delete' }));
        const confirm = await screen.findByRole('alertdialog');
        expect(within(confirm).getByText(/by Ann and its replies are removed/)).toBeInTheDocument();
        await user.click(within(confirm).getByRole('button', { name: 'Delete comment' }));
        await waitFor(() => expect(api.deleteAdminComment).toHaveBeenCalledWith(1));
        await waitFor(() => expect(api.getAdminBlogPosts).toHaveBeenCalledTimes(2)); // counts refreshed
    });
});

describe('admin CMS tags tab', () => {
    const tags = [
        { id: 1, name: 'Python', portfolio_count: 2, blog_count: 3 },
        { id: 2, name: 'python3', portfolio_count: 0, blog_count: 1 },
        { id: 3, name: 'Unused', portfolio_count: 0, blog_count: 0 },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
        search = new URLSearchParams('tab=tags');
        api.getAdminPortfolioItems.mockResolvedValue([]);
        api.getAdminBlogPosts.mockResolvedValue([]);
        api.getAdminTags.mockResolvedValue(tags);
    });

    it('lists tags by usage and hides the New button', async () => {
        renderAdmin(<AdminCmsPage />);
        await screen.findByText('python3');
        const rows = screen.getAllByRole('row');
        expect(within(rows[1]).getByText('Python')).toBeInTheDocument(); // most used first
        expect(screen.getByText('Unused', { selector: 'span.text-muted-foreground' })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /new/i })).not.toBeInTheDocument();
    });

    it('renames a tag and shows a duplicate-name error from the server', async () => {
        api.updateAdminTag
            .mockRejectedValueOnce(Object.assign(new Error('Bad'), { data: { name: ['A tag named "Python" already exists.'] } }))
            .mockResolvedValueOnce({ id: 2, name: 'Python 3' });
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        await user.click(await screen.findByRole('button', { name: 'Actions for tag python3' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
        const dialog = await screen.findByRole('dialog');
        const input = within(dialog).getByLabelText('Name');
        await user.clear(input);
        await user.type(input, 'PYTHON');
        await user.click(within(dialog).getByRole('button', { name: 'Rename' }));
        expect(await within(dialog).findByText(/already exists/)).toBeInTheDocument();
        await user.clear(input);
        await user.type(input, 'Python 3');
        await user.click(within(dialog).getByRole('button', { name: 'Rename' }));
        await waitFor(() => expect(api.updateAdminTag).toHaveBeenLastCalledWith(2, { name: 'Python 3' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('merges a tag into another', async () => {
        api.mergeAdminTag.mockResolvedValue({ id: 1, name: 'Python' });
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        await user.click(await screen.findByRole('button', { name: 'Actions for tag python3' }));
        await user.click(await screen.findByRole('menuitem', { name: /merge into/i }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText(/1 entry move to the tag you pick/)).toBeInTheDocument();
        await user.click(within(dialog).getByRole('option', { name: /^Python/ }));
        await user.click(within(dialog).getByRole('button', { name: 'Merge into "Python"' }));
        await waitFor(() => expect(api.mergeAdminTag).toHaveBeenCalledWith(2, 1));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(toast.success).toHaveBeenCalledWith('Merged into "Python"');
    });

    it('deletes a tag after a warning that says how many entries lose it', async () => {
        api.deleteAdminTag.mockResolvedValue(null);
        const user = userEvent.setup();
        renderAdmin(<AdminCmsPage />);
        await user.click(await screen.findByRole('button', { name: 'Actions for tag Python' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
        const confirm = await screen.findByRole('alertdialog');
        expect(within(confirm).getByText(/removed from 5 entries/)).toBeInTheDocument();
        await user.click(within(confirm).getByRole('button', { name: 'Delete tag' }));
        await waitFor(() => expect(api.deleteAdminTag).toHaveBeenCalledWith(1));
    });
});
