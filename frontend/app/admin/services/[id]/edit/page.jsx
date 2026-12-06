'use client';

import { useParams } from 'next/navigation';
import ServiceEditorPage from '@/components/services/ServiceEditorPage';

export default function AdminEditServicePage() {
    const { id } = useParams() || {};
    return <ServiceEditorPage scope="admin" id={id} />;
}
