import { beforeAll, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderAdmin } from '@/test/admin-utils';
import BlogPostView from './BlogPostView';

// Only the post itself matters here; the rest of the page is stubbed.
vi.mock('@/hooks/usePublicBlog', () => ({
    usePublicBlogPost: (_slug, initialData) => ({ data: initialData, isPending: false, isError: false }),
    usePublicBlogPosts: () => ({ data: [] }),
    usePostReactions: () => ({ liked: false, bookmarked: false, likes: 0, toggleLike: vi.fn(), toggleBookmark: vi.fn() }),
}));
vi.mock('./CommentThread', () => ({ default: () => null }));
vi.mock('@/components/ShareModal', () => ({ default: () => null }));
vi.mock('@/components/site/PublicPage', () => ({ default: ({ children }) => <main>{children}</main> }));

const post = {
    id: 'BLG-001',
    slug: 'async-django',
    title: 'Async Django',
    content_markdown: 'Body text',
    tags: [],
    cover_url: 'https://cdn.test/cover.png',
    gallery: ['https://cdn.test/1.png', 'https://cdn.test/cover.png', 'https://cdn.test/2.png'],
    published_at: '2026-11-02T10:00:00Z',
};

// The carousel (embla) needs these; jsdom doesn't have them.
beforeAll(() => {
    window.matchMedia ??= () => ({ matches: false, media: '', addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    globalThis.IntersectionObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
            return [];
        }
    };
});

describe('BlogPostView images', () => {
    it('shows the cover as the hero and the rest as a gallery below the article', () => {
        renderAdmin(<BlogPostView slug="async-django" initialPost={post} />);
        const hero = document.querySelector('article img[src="https://cdn.test/cover.png"]');
        expect(hero).not.toBeNull();
        const gallery = screen.getByRole('region', { name: 'Gallery' });
        expect(within(gallery).getByText('1 / 2')).toBeInTheDocument(); // cover isn't repeated
        expect(within(gallery).getByRole('img', { name: 'Async Django, image 1 of 2' })).toHaveAttribute('src', 'https://cdn.test/1.png');
    });

    it('has no gallery section when there are no extra images', () => {
        renderAdmin(<BlogPostView slug="async-django" initialPost={{ ...post, gallery: [] }} />);
        expect(screen.queryByRole('region', { name: 'Gallery' })).not.toBeInTheDocument();
    });
});
