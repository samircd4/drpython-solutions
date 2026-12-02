'use client';

import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import InboxPage from '@/components/admin/inbox/InboxPage';

// useSearchParams needs a Suspense boundary so the route can still be prerendered.
export default function AdminCommunicationsPage() {
    return (
        <Suspense fallback={<Skeleton className="h-96" />}>
            <InboxPage />
        </Suspense>
    );
}
