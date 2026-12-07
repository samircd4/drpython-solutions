'use client';

import { useParams } from 'next/navigation';
import CmsEditorPage from '@/components/admin/cms/CmsEditorPage';

/** Seller mode: edit one of your own case studies (another seller's id shows "doesn't exist"). */
export default function SellerEditPortfolioPage() {
    const { id } = useParams() || {};
    return (
        <div className="w-full flex-grow px-3 pb-3 lg:px-6 lg:pb-6">
            <CmsEditorPage kind="portfolio" scope="seller" id={id} />
        </div>
    );
}
