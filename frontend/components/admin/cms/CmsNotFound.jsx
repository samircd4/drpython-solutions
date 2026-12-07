import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/admin/PageState';
import { cmsListHref } from '@/hooks/useAdminCms';

/** Unknown content type in the URL, or an entry that no longer exists. */
export default function CmsNotFound({ kind, href, label = 'Back to content' }) {
    return (
        <EmptyState icon={FileQuestion} title="This entry doesn't exist" description="It may have been deleted, or the link is wrong.">
            <Button asChild size="sm" variant="outline" className="mt-2">
                <Link href={href ?? cmsListHref(kind)}>{label}</Link>
            </Button>
        </EmptyState>
    );
}
