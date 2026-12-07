'use client';

import CmsEditorPage from '@/components/admin/cms/CmsEditorPage';

/** Seller mode: write a new blog post. */
export default function SellerNewBlogPostPage() {
    return (
        <div className="w-full flex-grow px-3 pb-3 lg:px-6 lg:pb-6">
            <CmsEditorPage kind="blog" scope="seller" />
        </div>
    );
}
