'use client';

import { useParams } from 'next/navigation';
import CmsEditor from '@/components/admin/cms/CmsEditor';
import CmsNotFound from '@/components/admin/cms/CmsNotFound';
import { CMS } from '@/hooks/useAdminCms';

/** /admin/cms/portfolio/new and /admin/cms/blog/new */
export default function AdminCmsNewPage() {
    const { kind } = useParams() || {};
    if (!CMS[kind]) return <CmsNotFound />;
    return <CmsEditor kind={kind} entry={null} />;
}
