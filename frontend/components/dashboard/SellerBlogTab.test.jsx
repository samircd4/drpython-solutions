import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import SellerBlogTab from './SellerBlogTab';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({
    api: { getSellerBlog: vi.fn(), deleteSellerBlog: vi.fn(), updateSellerBlog: vi.fn() },
}));

const POSTS = [
    { id: 'BLG-001', title: 'Scaling Celery', slug: 'scaling-celery', tags: [{ id: 1, name: 'Django' }], published: true, published_at: '2026-11-01T10:00:00Z', created_at: '2026-11-01T10:00:00Z', views_count: 12, likes_count: 3, comments_count: 2 },
    { id: 'BLG-002', title: 'Draft notes', slug: 'draft-notes', tags: [], published: false, published_at: null, created_at: '2026-11-02T10:00:00Z', views_count: 0, likes_count: 0, comments_count: 0 },
];

describe('SellerBlogTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getSellerBlog.mockResolvedValue(POSTS);
    });

    it('lists own posts with seller edit links, tags and a plain comment count', async () => {
        renderAdmin(<SellerBlogTab />);
        expect(await screen.findByRole('link', { name: 'Scaling Celery' })).toHaveAttribute('href', '/dashboard/blog/BLG-001/edit');
        expect(screen.getByText('Django')).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /new article/i })[0]).toHaveAttribute('href', '/dashboard/blog/new');
        // No moderation for sellers: the count isn't a button and the row menu has no Comments item.
        expect(screen.queryByRole('button', { name: /comments on/i })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Actions for Scaling Celery' }));
        expect(screen.queryByRole('menuitem', { name: 'Comments' })).not.toBeInTheDocument();
    });

    it('publishes from the table through the seller endpoint', async () => {
        api.updateSellerBlog.mockResolvedValue({});
        renderAdmin(<SellerBlogTab />);
        await userEvent.click(await screen.findByRole('switch', { name: 'Published: Draft notes' }));
        await waitFor(() => expect(api.updateSellerBlog).toHaveBeenCalledWith('BLG-002', { published: true }));
    });

    it('deletes only after confirming', async () => {
        api.deleteSellerBlog.mockResolvedValue({});
        renderAdmin(<SellerBlogTab />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for Draft notes' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
        expect(api.deleteSellerBlog).not.toHaveBeenCalled();
        await userEvent.click(await screen.findByRole('button', { name: 'Delete article' }));
        await waitFor(() => expect(api.deleteSellerBlog).toHaveBeenCalledWith('BLG-002'));
    });
});
