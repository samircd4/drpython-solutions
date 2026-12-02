'use client';

import { useParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/admin/PageState';
import CmsEditor from '@/components/admin/cms/CmsEditor';
import CmsNotFound from '@/components/admin/cms/CmsNotFound';
import { CMS, useAdminCmsEntry } from '@/hooks/useAdminCms';

/** /admin/cms/portfolio/PF-001/edit and /admin/cms/blog/BLG-001/edit */
export default function AdminCmsEditPage() {
    const { kind, id } = useParams() || {};
    const valid = Boolean(CMS[kind]);
    const entry = useAdminCmsEntry(valid ? kind : null, valid ? id : null);

    if (!valid || entry.error?.status === 404) return <CmsNotFound kind={valid ? kind : undefined} />;
    if (entry.isPending) {
        return (
            <div className="space-y-4" aria-busy="true" aria-label="Loading entry">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-7 w-2/3" />
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
                    <Skeleton className="h-[32rem]" />
                    <Skeleton className="h-64" />
                </div>
            </div>
        );
    }
    if (entry.isError) return <ErrorState title="Could not load this entry" error={entry.error} onRetry={entry.refetch} />;
    return <CmsEditor key={entry.data.id} kind={kind} entry={entry.data} />;
}
