import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const created = () => Promise.resolve(new Response(JSON.stringify({ id: 1 }), { status: 201, headers: { 'Content-Type': 'application/json' } }));
const JWT = 'aaa.bbb.ccc';

describe('api.createBlogComment', () => {
    beforeEach(() => {
        global.fetch = vi.fn(created);
        localStorage.clear();
    });
    afterEach(() => vi.restoreAllMocks());

    const lastInit = () => global.fetch.mock.calls.at(-1)[1] ?? {};
    const authHeader = () => new Headers(lastInit().headers).get('Authorization');

    it('posts anonymously without an Authorization header', async () => {
        await api.createBlogComment('my post', { author_name: 'Ann', content: 'Hi' });
        const [url] = global.fetch.mock.calls.at(-1);
        expect(new URL(String(url)).pathname).toBe('/public/blog/my%20post/comments/');
        expect(lastInit().method).toBe('POST');
        expect(authHeader()).toBeNull();
    });

    it('sends the token when signed in, so the comment is linked to the member', async () => {
        localStorage.setItem('access_token', JWT);
        await api.createBlogComment('post', { author_name: 'Ann', content: 'Hi' });
        expect(authHeader()).toBe(`Bearer ${JWT}`);
    });
});
