'use client';

import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/admin/PageState';
import ServiceEditor from '@/components/services/ServiceEditor';
import { SERVICE_SCOPES, useEditableService } from '@/hooks/useServiceEditor';

function EditorSkeleton() {
    return (
        <div className="space-y-4" aria-busy="true" aria-label="Loading service">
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
 * /admin/services/new, /admin/services/[id]/edit, /dashboard/services/new and
 * /dashboard/services/[id]/edit. Without `id` it opens an empty editor.
 */
export default function ServiceEditorPage({ scope, id }) {
    const cfg = SERVICE_SCOPES[scope];
    const query = useEditableService(scope, id);

    if (!id) return <ServiceEditor scope={scope} />;
    // A seller asking for someone else's listing gets 404 too (the API only finds their own).
    if (query.error?.status === 404) {
        return (
            <EmptyState icon={FileQuestion} title="This service doesn't exist" description="It may have been deleted, or the link is wrong.">
                <Button asChild size="sm" variant="outline" className="mt-2">
                    <Link href={cfg.listHref}>Back to {cfg.listLabel.toLowerCase()}</Link>
                </Button>
            </EmptyState>
        );
    }
    if (query.isPending) return <EditorSkeleton />;
    if (query.isError) return <ErrorState title="Could not load this service" error={query.error} onRetry={query.refetch} />;
    return <ServiceEditor key={query.data.id} scope={scope} service={query.data} />;
}
