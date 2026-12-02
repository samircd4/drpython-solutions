'use client';

import { useParams } from 'next/navigation';
import ServiceForm from '@/components/services/ServiceForm';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/admin/PageState';
import { useAdminService } from '@/hooks/useAdminServices';

export default function AdminEditServicePage() {
    const { id } = useParams() || {};
    const { data: service, isPending, isError, error, refetch } = useAdminService(id);

    if (isPending) {
        return (
            <div className="space-y-4" aria-busy="true" aria-label="Loading service">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-96" />
            </div>
        );
    }
    if (isError) return <ErrorState title="Could not load this service" error={error} onRetry={refetch} />;

    // ServiceForm is redesigned in phase 4 (seller dashboard); it still sets its own styles.
    return (
        <div className="text-foreground">
            <ServiceForm initialData={service} isSeller={false} backUrl="/admin/services" />
        </div>
    );
}
