'use client';

import CmsEditorPage from '@/components/admin/cms/CmsEditorPage';

/** Seller mode: write a new case study. */
export default function SellerNewPortfolioPage() {
    return (
        <div className="w-full flex-grow px-3 pb-3 lg:px-6 lg:pb-6">
            <CmsEditorPage kind="portfolio" scope="seller" />
        </div>
    );
}
