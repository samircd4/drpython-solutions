'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/admin/PageState';
import CmsEditor from '@/components/admin/cms/CmsEditor';
import CmsNotFound from '@/components/admin/cms/CmsNotFound';
import { cmsConfig, useCmsEntry } from '@/hooks/useAdminCms';

function EditorSkeleton() {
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

/**
 * Loads one CMS entry and opens the editor; without `id` it opens an empty one.
 * Used by /admin/cms/[kind]/… and the seller pages under /dashboard/portfolio/….
 * A seller asking for someone else's entry gets a 404 too (the API only finds their own).
 */
export default function CmsEditorPage({ kind, id, scope = 'admin' }) {
    const cfg = cmsConfig(kind, scope);
    const entry = useCmsEntry(cfg ? kind : null, cfg ? id : null, scope);

    if (!cfg) return <CmsNotFound />;
    if (!id) return <CmsEditor kind={kind} scope={scope} entry={null} />;
    if (entry.error?.status === 404) {
        return scope === 'admin' ? (
            <CmsNotFound kind={kind} />
        ) : (
            <CmsNotFound href={cfg.listHref} label={`Back to ${cfg.listLabel.toLowerCase()}`} />
        );
    }
    if (entry.isPending) return <EditorSkeleton />;
    if (entry.isError) return <ErrorState title="Could not load this entry" error={entry.error} onRetry={entry.refetch} />;
    return <CmsEditor key={entry.data.id} kind={kind} scope={scope} entry={entry.data} />;
}
