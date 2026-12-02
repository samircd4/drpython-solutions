import { describe, expect, it } from 'vitest';
import { blogPostSchema, emptyBlogPost, emptyPortfolio, portfolioSchema, slugify, toFormValues, toPayload } from './cms';

describe('cms schema', () => {
    it('slugifies titles', () => {
        expect(slugify('  Hello, World! ')).toBe('hello-world');
        expect(slugify('Café — Scraping 101')).toBe('cafe-scraping-101');
        expect(slugify('a  --  b')).toBe('a-b');
    });

    it('requires a title and content, and checks slug characters and URLs', () => {
        const r = portfolioSchema.safeParse({
            ...emptyPortfolio,
            slug: 'bad slug!',
            live_url: 'example.com',
        });
        expect(r.success).toBe(false);
        const fields = r.error.issues.map((i) => i.path[0]);
        expect(fields).toEqual(expect.arrayContaining(['title', 'content_markdown', 'slug', 'live_url']));
    });

    it('accepts a minimal blog post with a blank slug', () => {
        const r = blogPostSchema.safeParse({ ...emptyBlogPost, title: 'Post', content_markdown: 'Body' });
        expect(r.success).toBe(true);
    });

    it('maps API records to form values (tag objects → names, nulls → defaults)', () => {
        const v = toFormValues('portfolio', {
            id: 'PF-001',
            title: 'T',
            slug: 't',
            tags: [{ id: 1, name: 'Django' }],
            live_url: null,
            is_published: false,
            content_markdown: 'x',
        });
        expect(v.tags).toEqual(['Django']);
        expect(v.live_url).toBe('');
        expect(v.is_published).toBe(false);
        expect(v).not.toHaveProperty('id');
    });

    it('builds payloads: blank slug dropped, empty optional URLs sent as null', () => {
        const p = toPayload('portfolio', { ...emptyPortfolio, title: 'T', content_markdown: 'x' });
        expect(p).not.toHaveProperty('slug');
        expect(p).not.toHaveProperty('client_name');
        expect(p.live_url).toBeNull();
        expect(p.github_url).toBeNull();
        expect(toPayload('blog', { ...emptyBlogPost, slug: 'keep' }).slug).toBe('keep');
    });
});
