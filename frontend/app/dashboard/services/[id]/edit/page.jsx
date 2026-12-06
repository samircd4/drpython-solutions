'use client';

import { useParams } from 'next/navigation';
import ServiceEditorPage from '@/components/services/ServiceEditorPage';

export default function SellerEditServicePage() {
    const { id } = useParams() || {};
    return (
        <div className="w-full flex-grow px-3 pb-3 lg:px-6 lg:pb-6">
            <ServiceEditorPage scope="seller" id={id} />
        </div>
    );
}
