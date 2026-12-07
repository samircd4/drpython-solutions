'use client';

import { useParams } from 'next/navigation';
import CmsEditorPage from '@/components/admin/cms/CmsEditorPage';

/** /admin/cms/portfolio/PF-001/edit and /admin/cms/blog/BLG-001/edit */
export default function AdminCmsEditPage() {
    const { kind, id } = useParams() || {};
    return <CmsEditorPage kind={kind} id={id} />;
}
