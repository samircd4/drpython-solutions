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
 * Seller dashboard → My articles: the seller's own blog posts, on the same table as the admin CMS.
 * Writing and editing happen at /dashboard/blog/new and /…/[id]/edit.
 */
export default function SellerBlogTab() {
    const del = useDeleteCmsEntry('blog', 'seller');
    const [toDelete, setToDelete] = useState(null);

    return (
        <div className="space-y-4">
            <PageHeader
                title="My articles"
                description="Articles you write. Published ones appear on the public blog under your name."
                actions={
                    <Button asChild className="h-9">
                        <Link href={SELLER_CMS.blog.newHref}>
                            <Plus />
                            New article
                        </Link>
                    </Button>
                }
            />
            <CmsTable kind="blog" scope="seller" onDelete={({ entry }) => setToDelete(entry)} />
            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(open) => !open && setToDelete(null)}
                title="Delete this article?"
                description={toDelete ? `"${toDelete.title}" and its comments are removed from the public blog for good. This can't be undone.` : undefined}
                confirmLabel="Delete article"
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}
