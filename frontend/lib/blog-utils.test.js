import { describe, expect, it } from 'vitest';
import { countComments, filterPosts, formatPostDate, postExcerpt, postHref, postTags, tagCounts } from './blog-utils';

const posts = [
    { id: 'BLG-1', slug: 'scraping', title: 'Scraping with Playwright', content_markdown: 'Asyncio pools.', tags: [{ name: 'Python' }, { name: 'Scraping' }] },
    { id: 'BLG-2', title: 'Django tips', content_markdown: 'Querysets and indexes.', tags: ['Python'] },
    { id: 'BLG-3', title: 'Stores', content_markdown: 'Shopify themes.', tags: [] },
];

describe('blog utils', () => {
    it('builds links and reads tags', () => {
        expect(postHref(posts[0])).toBe('/blog/scraping');
        expect(postHref(posts[1])).toBe('/blog/BLG-2');
        expect(postTags(posts[0])).toEqual(['Python', 'Scraping']);
        expect(postTags({})).toEqual([]);
    });

    it('formats dates in UTC', () => {
        expect(formatPostDate('2026-07-31T23:30:00Z')).toBe('Jul 31, 2026');
        expect(formatPostDate('nope')).toBe('');
    });

    it('takes the first prose paragraph for the excerpt', () => {
        const md = '# Title\n\n```py\nprint(1)\n```\n\nThe **real** intro with a [link](https://x.y) here.\n\nSecond.';
        expect(postExcerpt(md)).toBe('The real intro with a link here.');
        expect(postExcerpt('word '.repeat(80), 40).endsWith('…')).toBe(true);
        expect(postExcerpt('')).toBe('');
    });

    it('counts tags, most used first', () => {
        expect(tagCounts(posts)).toEqual([
            { tag: 'Python', count: 2 },
            { tag: 'Scraping', count: 1 },
        ]);
    });

    it('filters by tag and search (title or body)', () => {
        expect(filterPosts(posts, { tag: 'python' }).map((p) => p.id)).toEqual(['BLG-1', 'BLG-2']);
        expect(filterPosts(posts, { search: 'shopify' }).map((p) => p.id)).toEqual(['BLG-3']);
        expect(filterPosts(posts, { tag: 'Python', search: 'index' }).map((p) => p.id)).toEqual(['BLG-2']);
    });

    it('counts nested replies', () => {
        expect(countComments([{ replies: [{ replies: [{}] }, {}] }, {}])).toBe(5);
        expect(countComments([])).toBe(0);
    });
});
