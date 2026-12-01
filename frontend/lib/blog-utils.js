// Pure helpers for the public journal (/blog, /blog/[id]).

export function postHref(post) {
    return `/blog/${encodeURIComponent(post.slug || post.id)}`;
}

export function postTags(post) {
    return (post?.tags ?? []).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean);
}

/** "2026-07-26T23:36:30Z" → "Jul 26, 2026" (UTC so server and browser agree). */
export function formatPostDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** First prose paragraph of the markdown, stripped of markup, cut at a word boundary. */
export function postExcerpt(markdown, max = 180) {
    if (!markdown) return '';
    const para =
        markdown
            .split(/\n\s*\n/)
            .map((b) => b.trim())
            .find((b) => b && !/^(#|```|>|[-*+] |\d+\. |!\[|\||---)/.test(b)) || '';
    const text = para
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/[`*_~]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).trimEnd()}…`;
}

/** Tags with counts, most used first, ties alphabetical. */
export function tagCounts(posts = []) {
    const counts = new Map();
    posts.forEach((p) => postTags(p).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }));
}

export function filterPosts(posts = [], { tag = null, search = '' } = {}) {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
        if (tag && !postTags(p).some((t) => t.toLowerCase() === tag.toLowerCase())) return false;
        if (q && !`${p.title ?? ''} ${p.content_markdown ?? ''}`.toLowerCase().includes(q)) return false;
        return true;
    });
}

/** Top-level comments plus all nested replies. */
export function countComments(list = []) {
    return list.reduce((n, c) => n + 1 + countComments(c.replies ?? []), 0);
}
