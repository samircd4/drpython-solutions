'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Globe, Store, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import ConversationList from '@/components/admin/inbox/ConversationList';
import ConversationPane from '@/components/admin/inbox/ConversationPane';
import { DirectList, DirectPane } from '@/components/admin/inbox/DirectConversations';
import { rowName } from '@/components/admin/inbox/ConversationRow';
import {
    useDeleteConversation,
    useDirectConversations,
    useInboxLists,
    useInboxWatchSocket,
} from '@/hooks/useAdminInbox';
import { useNow } from '@/hooks/useNow';
import { INBOX_TABS, countSupportPending, sumUnread } from '@/lib/admin-inbox';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

const TAB_META = {
    clients: { label: 'Clients', icon: Users },
    sellers: { label: 'Sellers', icon: Store },
    // Client↔seller conversations: read-only for staff.
    direct: { label: 'Direct', icon: ArrowLeftRight },
    visitors: { label: 'Visitors', icon: Globe },
};

/**
 * The selection lives in the URL: ?tab=clients|sellers|direct|visitors&id=<row id>.
 * Opening a conversation pushes a history entry (Back returns to the list); switching tabs
 * replaces it. State must be null so Next syncs useSearchParams (see /admin/cms).
 */
function setInboxUrl({ tab, id }, mode = 'replace') {
    const sp = new URLSearchParams();
    sp.set('tab', tab);
    if (id != null) sp.set('id', String(id));
    const url = `${window.location.pathname}?${sp}`;
    if (mode === 'push') window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
}

/** Read the URL, accepting the older ?client=CLT-… and ?seller=SLR-… deep links too. */
function useInboxUrl() {
    const params = useSearchParams();
    const legacyClient = params.get('client');
    const legacySeller = params.get('seller');
    const legacy = legacySeller ? 'sellers' : legacyClient ? 'clients' : null;
    const rawTab = params.get('tab');
    const tab = legacy ?? (INBOX_TABS.includes(rawTab) ? rawTab : 'clients');
    const id = legacySeller || legacyClient || params.get('id') || null;

    // Rewrite an old-style link to the new form (one history entry, no navigation).
    useEffect(() => {
        if (legacy) setInboxUrl({ tab: legacy, id: legacySeller || legacyClient });
    }, [legacy, legacyClient, legacySeller]);

    return { tab, id };
}

/**
 * /admin/communications: support conversations with clients, sellers and visitors in one inbox,
 * plus the client↔seller conversations staff can read (the Direct tab).
 */
export default function InboxPage() {
    const { tab, id: selectedId } = useInboxUrl();
    const now = useNow();
    const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.getMe(), retry: false });
    const lists = useInboxLists();
    const direct = useDirectConversations();
    const queries = { clients: lists.clients, sellers: lists.sellers, direct, visitors: lists.visitors };
    const [search, setSearch] = useState({ clients: '', sellers: '', direct: '', visitors: '' });
    const [toDelete, setToDelete] = useState(null); // { kind, row }
    const del = useDeleteConversation();

    const selectedRow = selectedId
        ? (queries[tab].data ?? []).find((r) => String(r.id) === String(selectedId)) ?? null
        : null;

    // The watch socket keeps this in a ref, so a fresh object each render is fine.
    const active = !selectedRow
        ? null
        : tab === 'direct'
          ? { kind: 'direct', id: selectedRow.id }
          : tab === 'visitors'
            ? { kind: 'guest', id: selectedRow.id }
            : { kind: 'thread', userId: selectedRow.user_id };

    const watch = useInboxWatchSocket({ enabled: Boolean(me.data?.is_staff), active });

    const select = (row) => setInboxUrl({ tab, id: row.id }, 'push');
    const back = () => setInboxUrl({ tab });

    // Totals on the tabs. The open conversation is read as it arrives, so it never counts.
    // The Direct tab counts conversations waiting for support to join.
    const unread = (kind) => {
        const rows = queries[kind].data ?? [];
        if (kind === 'direct') return countSupportPending(rows);
        const open = kind === tab && selectedRow ? selectedRow.unread_count || 0 : 0;
        return sumUnread(rows) - open;
    };

    const deleting = toDelete ? rowName(toDelete.row, toDelete.kind) : '';

    return (
        <div className="-m-4 flex h-[calc(100dvh-var(--header-height))] flex-col overflow-hidden md:-m-6">
            <Tabs
                value={tab}
                onValueChange={(next) => setInboxUrl({ tab: next })}
                className="flex min-h-0 flex-1 flex-col gap-0"
            >
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3 md:px-6">
                    <h1 className="text-xl font-semibold text-foreground">Messages</h1>
                    <TabsList>
                        {INBOX_TABS.map((kind) => {
                            const { label, icon: Icon } = TAB_META[kind];
                            const count = unread(kind);
                            return (
                                <TabsTrigger key={kind} value={kind} className="cursor-pointer gap-1.5">
                                    <Icon className="hidden sm:block" />
                                    {label}
                                    {count > 0 && (
                                        <Badge className="h-5 min-w-5 rounded-full px-1.5 tabular-nums">
                                            {count > 99 ? '99+' : count}
                                            <span className="sr-only"> unread</span>
                                        </Badge>
                                    )}
                                </TabsTrigger>
                            );
                        })}
                    </TabsList>
                </div>

                <TabsContent value="direct" className="flex min-h-0 flex-1">
                    <DirectList
                        query={direct}
                        search={search.direct}
                        onSearch={(value) => setSearch((s) => ({ ...s, direct: value }))}
                        selectedId={selectedId}
                        onSelect={select}
                        now={now}
                        className={cn(
                            'w-full shrink-0 border-border lg:w-80 lg:border-r',
                            selectedRow ? 'hidden lg:flex' : 'flex',
                        )}
                    />
                    <DirectPane row={tab === 'direct' ? selectedRow : null} loading={Boolean(selectedId) && direct.isPending} onBack={back} now={now} />
                </TabsContent>

                {INBOX_TABS.filter((kind) => kind !== 'direct').map((kind) => (
                    <TabsContent key={kind} value={kind} className="flex min-h-0 flex-1">
                        <ConversationList
                            kind={kind}
                            query={queries[kind]}
                            search={search[kind]}
                            onSearch={(value) => setSearch((s) => ({ ...s, [kind]: value }))}
                            selectedId={selectedId}
                            onSelect={select}
                            onDelete={(row) => setToDelete({ kind, row })}
                            now={now}
                            className={cn(
                                'w-full shrink-0 border-border lg:w-80 lg:border-r',
                                selectedRow ? 'hidden lg:flex' : 'flex',
                            )}
                        />
                        <ConversationPane
                            kind={kind}
                            row={selectedRow}
                            loading={Boolean(selectedId) && queries[kind].isPending}
                            onBack={back}
                            onDelete={(row) => setToDelete({ kind, row })}
                            now={now}
                            watch={watch}
                        />
                    </TabsContent>
                ))}
            </Tabs>

            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(open) => !open && setToDelete(null)}
                title="Delete this conversation?"
                description={`Every message with ${deleting} is deleted for good, for both sides. This can't be undone.`}
                confirmLabel="Delete conversation"
                pending={del.isPending}
                onConfirm={() =>
                    del.mutate(toDelete, {
                        onSuccess: () => {
                            // A visitor session is gone; a client or seller stays, with an empty thread.
                            if (toDelete.kind === 'visitors' && String(toDelete.row.id) === String(selectedId)) back();
                            setToDelete(null);
                        },
                    })
                }
            />
        </div>
    );
}
