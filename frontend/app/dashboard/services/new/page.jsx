'use client';

import ServiceEditorPage from '@/components/services/ServiceEditorPage';

export default function SellerNewServicePage() {
    return (
        <div className="w-full flex-grow px-3 pb-3 lg:px-6 lg:pb-6">
            <ServiceEditorPage scope="seller" />
        </div>
    );
}
