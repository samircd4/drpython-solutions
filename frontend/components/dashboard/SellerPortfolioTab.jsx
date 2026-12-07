'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { PageHeader } from '@/components/admin/PageState';
import CmsTable from '@/components/admin/cms/CmsTable';
import { SELLER_CMS, useDeleteCmsEntry } from '@/hooks/useAdminCms';

/**
 * Seller dashboard → My portfolio: the seller's own case studies, on the same table as the
 * admin CMS. Writing and editing happen at /dashboard/portfolio/new and /…/[id]/edit.
 */
export default function SellerPortfolioTab() {
    const del = useDeleteCmsEntry('portfolio', 'seller');
    const [toDelete, setToDelete] = useState(null);

    return (
        <div className="space-y-4">
            <PageHeader
                title="My portfolio"
                description="Case studies of your work. Published ones appear on the public portfolio under your name."
                actions={
                    <Button asChild className="h-9">
                        <Link href={SELLER_CMS.portfolio.newHref}>
                            <Plus />
                            New case study
                        </Link>
                    </Button>
                }
            />
            <CmsTable kind="portfolio" scope="seller" onDelete={({ entry }) => setToDelete(entry)} />
            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(open) => !open && setToDelete(null)}
                title="Delete this case study?"
                description={toDelete ? `"${toDelete.title}" is removed from the public portfolio for good. This can't be undone.` : undefined}
                confirmLabel="Delete case study"
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}
