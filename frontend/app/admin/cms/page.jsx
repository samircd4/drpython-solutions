'use client';

import { Suspense, useCallback, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, Briefcase, Plus, Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { PageHeader } from '@/components/admin/PageState';
import CmsTable from '@/components/admin/cms/CmsTable';
import CmsTagsTable from '@/components/admin/cms/CmsTagsTable';
import CommentsSheet from '@/components/admin/cms/CommentsSheet';
import { CMS, cmsNewHref, useDeleteCmsEntry } from '@/hooks/useAdminCms';

// ?tab=journal shows the blog, ?tab=tags the tag manager; no param shows the portfolio.
// The editor pages link back here. "New" on the Tags tab creates a portfolio entry.
const TAB_TO_KIND = { portfolio: 'portfolio', journal: 'blog', tags: 'portfolio' };

/**
 * Switch tabs without a navigation. State must be null: copying window.history.state (Next's
 * `__NA` marker) makes Next skip the useSearchParams update (see /admin/projects).
 */
function setTabParam(tab) {
    const sp = new URLSearchParams(window.location.search);
    if (tab === 'portfolio') sp.delete('tab');
    else sp.set('tab', tab);
    const qs = sp.toString();
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
}

function CmsPageInner() {
    const params = useSearchParams();
    const tab = TAB_TO_KIND[params.get('tab')] ? params.get('tab') : 'portfolio';
    const kind = TAB_TO_KIND[tab];
    const [toDelete, setToDelete] = useState(null); // { kind, entry }
    const del = useDeleteCmsEntry(toDelete?.kind ?? 'portfolio');
    const deleting = toDelete && CMS[toDelete.kind].noun.toLowerCase();
    // Kept while the sheet animates closed, so its title doesn't blank out.
    const [comments, setComments] = useState({ post: null, open: false });
    // Stable, so the Journal table's column definitions don't rebuild every render.
    const openComments = useCallback((post) => setComments({ post, open: true }), []);

    return (
        <div className="space-y-4">
            <PageHeader
                title="Content"
                description="Portfolio case studies and journal posts on the public site."
                actions={
                    tab === 'tags' ? null : (
                        <Button asChild className="h-9">
                            <Link href={cmsNewHref(kind)}>
                                <Plus />
                                New {CMS[kind].noun.toLowerCase()}
                            </Link>
                        </Button>
                    )
                }
            />
            <Tabs value={tab} onValueChange={setTabParam} className="gap-4">
                <TabsList>
                    <TabsTrigger value="portfolio">
                        <Briefcase />
                        Portfolio
                    </TabsTrigger>
                    <TabsTrigger value="journal">
                        <BookOpen />
                        Journal
                    </TabsTrigger>
                    <TabsTrigger value="tags">
                        <Tags />
                        Tags
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="portfolio">
                    <CmsTable kind="portfolio" onDelete={setToDelete} />
                </TabsContent>
                <TabsContent value="journal">
                    <CmsTable kind="blog" onDelete={setToDelete} onComments={openComments} />
                </TabsContent>
                <TabsContent value="tags">
                    <CmsTagsTable />
                </TabsContent>
            </Tabs>

            <CommentsSheet
                post={comments.post}
                open={comments.open}
                onOpenChange={(open) => setComments((c) => ({ ...c, open }))}
            />

            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(open) => !open && setToDelete(null)}
                title={`Delete this ${deleting ?? 'entry'}?`}
                description={
                    toDelete
                        ? `"${toDelete.entry.title}" is removed from the public site for good. This can't be undone.`
                        : undefined
                }
                confirmLabel={`Delete ${deleting ?? 'entry'}`}
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.entry.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}

export default function AdminCmsPage() {
    return (
        <Suspense fallback={<Skeleton className="h-96" />}>
            <CmsPageInner />
        </Suspense>
    );
}
