import { cache } from 'react';
import JsonLd from '@/components/JsonLd';
import BlogPostView from '@/components/blog/BlogPostView';
import { fetchPublicJson } from '@/lib/public-fetch';
import { postExcerpt } from '@/lib/blog-utils';

import { SITE_URL as SITE } from '@/lib/site';

// Every GET of a post counts a view. `cache` makes generateMetadata and the page share
// one request, and the client gets it as initialData, so a visit counts once.
const getPost = cache(async (slug) => {
    try {
        return await fetchPublicJson(`/public/blog/${encodeURIComponent(slug)}/`, { cache: 'no-store' });
    } catch {
        return null; // 404 or API down: the client view shows the right state
    }
});

const absolute = (url) => (/^https?:\/\//.test(url || '') ? url : null);

export async function generateMetadata({ params }) {
    const { id } = await params;
    const post = await getPost(id);
    if (!post) return { title: 'Journal' };
    const description = postExcerpt(post.content_markdown, 160) || undefined;
    const canonical = `/blog/${encodeURIComponent(post.slug || post.id)}`;
    const image = absolute(post.cover_url || post.featured_image);
    return {
        title: post.title,
        description,
        alternates: { canonical },
        openGraph: {
            type: 'article',
            title: post.title,
            description,
            url: canonical,
            publishedTime: post.published_at || post.created_at || undefined,
            images: image ? [{ url: image }] : undefined,
        },
    };
}

export default async function BlogPostPage({ params }) {
    const { id } = await params;
    const post = await getPost(id);

    return (
        <>
            {post ? (
                <JsonLd
                    data={{
                        '@context': 'https://schema.org',
                        '@type': 'BlogPosting',
                        headline: post.title,
                        description: postExcerpt(post.content_markdown, 160) || post.title,
                        image: absolute(post.cover_url || post.featured_image) ? [post.cover_url || post.featured_image] : undefined,
                        datePublished: post.published_at || post.created_at,
                        author: {
                            '@type': 'Person',
                            name: post.author_username || 'Dr Python',
                            url: post.author_seller_slug
                                ? `${SITE}/sellers/${encodeURIComponent(post.author_seller_slug)}`
                                : undefined,
                        },
                        publisher: {
                            '@type': 'Organization',
                            name: 'Dr Python Solutions',
                            logo: { '@type': 'ImageObject', url: `${SITE}/images/logo/logo.png` },
                        },
                        mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE}/blog/${post.slug || post.id}` },
                    }}
                />
            ) : null}
            <BlogPostView slug={id} initialPost={post} />
        </>
    );
}
