'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeftRight, MessagesSquare, UserRound } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState } from '@/components/admin/PageState';
import ChatInfoPanel, { ChatInfoSlot, InfoToggleButton } from '@/components/chat/ChatInfoPanel';
import { MessagesSkeleton } from '@/components/chat/ChatPaneParts';
import { useUserSocket } from '@/components/chat/UserSocketProvider';
import ConversationList from '@/components/chat/messages/ConversationList';
import ConversationPane from '@/components/chat/messages/ConversationPane';
import SupportRequestNotice from '@/components/chat/messages/SupportRequestNotice';
import useDashboard from '@/hooks/useDashboard';
import { useInfoPanel } from '@/hooks/useChatPane';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useChatPeer, useChatSeller, useChatSupport, useChatThreads, useTeamStats } from '@/hooks/useMemberChat';
import { displayName } from '@/lib/admin-inbox';
import { peopleLabel } from '@/lib/member-chat';
import { cn } from '@/lib/utils';

const XL = '(min-width: 1280px)';
const TEAM_NAME = 'Dr Python Support';
const TEAM_AVATAR = '/images/logo/logo.png';

/**
 * /dashboard/comms: a client's conversations with sellers and a seller's with clients
 * ("people"), and the one thread with the Dr Python team ("support").
 *
 * URL: `?view=support` opens the team; `?thread=<id>` opens a conversation (a notice links
 * there); `?seller=<SLR-id or slug>` opens, or starts, a conversation with a seller (the
 * "Message" buttons on seller profiles, services and projects link there).
 */
export default function MessagesTab({ isSellerMode = false }) {
    const mode = isSellerMode ? 'seller' : 'client';
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { currentUser, handleSwitchRole } = useDashboard();
    const socket = useUserSocket();
    const support = useChatSupport(mode);
    const threads = useChatThreads(mode);

    const sellerRef = searchParams.get('seller');
    const threadParam = Number(searchParams.get('thread')) || null;
    const supportId = support.data?.thread_id ?? null;
    const view =
        searchParams.get('view') === 'support' || (threadParam != null && threadParam === supportId) ? 'support' : 'people';

    const setParams = (next) => {
        const params = new URLSearchParams(searchParams.toString());
        Object.entries(next).forEach(([k, v]) => (v == null ? params.delete(k) : params.set(k, String(v))));
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    };

    const me = currentUser
        ? { id: currentUser.id, name: displayName(currentUser), avatar: currentUser.avatar ?? null }
        : null;
    const peopleUnread = (threads.data ?? []).reduce((sum, t) => sum + (t.unread_count || 0), 0);
    const supportUnread = support.data?.unread_count || 0;
    const switchTo = (role) => handleSwitchRole(role === 'seller' ? 'seller' : 'buyer');
    // On phones an open conversation takes the whole area; its back button returns to the list.
    const conversationOpen = view === 'people' && Boolean(sellerRef || threadParam);

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
            {/* Manual activation: the tab rewrites the URL, so focus alone (arrow keys, a window
                regaining focus) must not switch it; a click, Enter or Space does. */}
            <Tabs
                value={view}
                activationMode="manual"
                className={cn(conversationOpen && 'hidden lg:flex')}
                onValueChange={(v) => setParams({ view: v === 'support' ? 'support' : null, thread: null, seller: null })}
            >
                <TabsList aria-label="Conversations">
                    <TabsTrigger value="people" className="cursor-pointer gap-2">
                        <UserRound aria-hidden="true" />
                        {peopleLabel(mode)}
                        <UnreadBadge count={peopleUnread} />
                    </TabsTrigger>
                    <TabsTrigger value="support" className="cursor-pointer gap-2">
                        <MessagesSquare aria-hidden="true" />
                        {TEAM_NAME}
                        <UnreadBadge count={supportUnread} />
                    </TabsTrigger>
                </TabsList>
            </Tabs>

            <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card">
                {view === 'support' ? (
                    <SupportConversation mode={mode} me={me} support={support} staffOnline={socket.staffOnline || Boolean(support.data?.staff_online)} />
                ) : (
                    <People
                        mode={mode}
                        me={me}
                        threads={threads}
                        threadId={threadParam}
                        sellerRef={sellerRef}
                        currentUser={currentUser}
                        onSelect={(id) => setParams({ thread: id, seller: null, view: null })}
                        onClose={() => setParams({ thread: null, seller: null })}
                        onSwitch={switchTo}
                    />
                )}
            </div>
        </div>
    );
}

function UnreadBadge({ count }) {
    if (!count) return null;
    return (
        <Badge className="h-5 min-w-5 justify-center rounded-full px-1.5 text-[11px]">
            {count}
            <span className="sr-only"> unread</span>
        </Badge>
    );
}

function SupportConversation({ mode, me, support, staffOnline }) {
    const stats = useTeamStats();
    const isWide = useMediaQuery(XL);
    const panel = useInfoPanel(isWide, 'dashboard-chat-info-open');
    const team = { name: TEAM_NAME, avatar: TEAM_AVATAR, online: staffOnline };

    if (support.isPending) return <PaneLoading />;
    if (support.isError) return <PaneError query={support} />;
    return (
        <ConversationPane
            mode={mode}
            threadId={support.data.thread_id}
            streamDraft
            target={{ support: true }}
            person={team}
            me={me}
            typingLabel="The team is typing"
            emptyDescription="Ask us anything about your projects, billing or account. The team usually answers within a few hours."
            placeholder="Message the team…"
            headerActions={<InfoToggleButton open={panel.open} isWide={isWide} onToggle={() => panel.setOpen(!panel.open)} />}
        >
            <ChatInfoSlot isWide={isWide} open={panel.open} onOpenChange={panel.setOpen} title={`About ${TEAM_NAME}`}>
                <ChatInfoPanel
                    variant="team"
                    role={mode}
                    person={{ ...team, subtitle: 'Support and project team' }}
                    query={stats}
                />
            </ChatInfoSlot>
        </ConversationPane>
    );
}

function People({ mode, me, threads, threadId, sellerRef, currentUser, onSelect, onClose, onSwitch }) {
    const socket = useUserSocket();
    const rows = threads.data ?? [];
    const open = rows.find((r) => r.id === threadId) ?? null;
    const showingConversation = Boolean(sellerRef || threadId);
    const isOnline = (userId) => userId != null && socket.onlineIds.has(userId);

    let pane;
    if (sellerRef && mode === 'seller') {
        pane = (
            <SwitchModeNotice
                title="Messages to sellers are sent from client mode"
                description="Switch to client mode to write to this seller."
                action="Switch to client mode"
                onSwitch={() => onSwitch('client')}
            />
        );
    } else if (sellerRef) {
        pane = <NewConversation key={sellerRef} sellerRef={sellerRef} me={me} onOpen={onSelect} onBack={onClose} isOnline={isOnline} />;
    } else if (open) {
        pane = (
            <DirectConversation
                key={open.id}
                mode={mode}
                row={open}
                me={me}
                online={isOnline(open.other?.user_id)}
                onBack={onClose}
            />
        );
    } else if (threadId && threads.isPending) {
        pane = <PaneLoading />;
    } else if (threadId && threads.isSuccess && !threads.isFetching) {
        const other = mode === 'seller' ? 'client' : 'seller';
        const canSwitch = other === 'client' || currentUser?.is_seller || currentUser?.is_both;
        pane = (
            <SwitchModeNotice
                title="This conversation isn't in this mode"
                description={canSwitch ? `It may be one of your ${other} conversations.` : 'It may have been removed.'}
                action={canSwitch ? `Switch to ${other} mode` : null}
                onSwitch={() => onSwitch(other)}
            />
        );
    } else if (threadId) {
        pane = <PaneLoading />;
    } else {
        pane = (
            <div className="hidden flex-1 flex-col items-center justify-center gap-2 p-6 text-center lg:flex">
                <MessagesSquare className="size-6 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Choose a conversation to read it here.</p>
            </div>
        );
    }

    return (
        <>
            <nav
                aria-label={peopleLabel(mode)}
                className={cn(
                    'min-h-0 w-full shrink-0 overflow-y-auto border-border lg:w-80 lg:border-r',
                    showingConversation && 'hidden lg:block',
                )}
            >
                <ConversationList
                    query={threads}
                    activeId={threadId}
                    onSelect={(row) => onSelect(row.id)}
                    isOnline={isOnline}
                    typing={socket.typing}
                    emptyTitle="No conversations yet"
                    emptyDescription={
                        mode === 'seller'
                            ? 'When a client writes to you, the conversation appears here.'
                            : 'Write to a seller from their profile, a service or one of your projects.'
                    }
                    emptyAction={
                        mode === 'client' ? (
                            <Button asChild variant="outline" size="sm" className="mt-2">
                                <Link href="/sellers">Browse sellers</Link>
                            </Button>
                        ) : null
                    }
                />
            </nav>
            <div className={cn('min-h-0 min-w-0 flex-1', showingConversation ? 'flex' : 'hidden lg:flex')}>{pane}</div>
        </>
    );
}

function DirectConversation({ mode, row, me, online, onBack }) {
    const other = row.other ?? {};
    const profileHref = mode === 'client' && other.seller_slug ? `/sellers/${other.seller_slug}` : null;
    const peer = useChatPeer(mode, row.id);
    const isWide = useMediaQuery(XL);
    const panel = useInfoPanel(isWide, 'dashboard-chat-info-open');
    const name = other.name || 'Unknown';
    const subtitle = mode === 'client' ? peer.data?.seller?.headline || 'Seller' : 'Client';
    return (
        <ConversationPane
            mode={mode}
            threadId={row.id}
            person={{ name, avatar: other.avatar ?? null, online }}
            me={me}
            direct
            notice={
                <SupportRequestNotice
                    mode={mode}
                    threadId={row.id}
                    support={row.support ?? null}
                    meId={me?.id}
                    otherRole={other.role || (mode === 'client' ? 'seller' : 'client')}
                />
            }
            onBack={onBack}
            headerActions={
                <>
                    {profileHref && (
                        <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                            <Link href={profileHref}>View profile</Link>
                        </Button>
                    )}
                    <InfoToggleButton open={panel.open} isWide={isWide} onToggle={() => panel.setOpen(!panel.open)} />
                </>
            }
            emptyDescription="Say hello."
        >
            <ChatInfoSlot isWide={isWide} open={panel.open} onOpenChange={panel.setOpen} title={`About ${name}`}>
                <ChatInfoPanel
                    variant="peer-member"
                    role={mode}
                    person={{ name, avatar: other.avatar ?? null, online, subtitle }}
                    query={peer}
                >
                    {profileHref && (
                        <Button asChild variant="outline" size="sm" className="w-full">
                            <Link href={profileHref}>View public profile</Link>
                        </Button>
                    )}
                </ChatInfoPanel>
            </ChatInfoSlot>
        </ConversationPane>
    );
}

/** A client opening a conversation with a seller from a "Message" button. */
function NewConversation({ sellerRef, me, onOpen, onBack, isOnline }) {
    const seller = useChatSeller(sellerRef);
    const existing = seller.data?.thread_id ?? null;

    // Already talking: open that conversation instead.
    useEffect(() => {
        if (existing != null) onOpen(existing);
    }, [existing, onOpen]);

    if (seller.isPending || existing != null) return <PaneLoading />;
    if (seller.isError) {
        return (
            <div className="flex-1 p-4">
                <ErrorState
                    title={seller.error?.status === 404 ? "This seller can't be messaged" : 'Could not open this conversation'}
                    error={seller.error?.status === 404 ? { message: 'The seller may have hidden their profile.' } : seller.error}
                    onRetry={seller.error?.status === 404 ? undefined : seller.refetch}
                />
            </div>
        );
    }
    const s = seller.data.seller;
    return (
        <ConversationPane
            mode="client"
            threadId={null}
            target={{ sellerRef }}
            person={{ name: s.name, avatar: s.avatar ?? null, online: isOnline(s.user_id) }}
            me={me}
            direct
            notice={<SupportRequestNotice mode="client" threadId={null} support={null} />}
            onBack={onBack}
            onThreadCreated={onOpen}
            emptyTitle={`Write to ${s.name}`}
            emptyDescription="Describe what you need. The seller is notified and can reply here."
            placeholder={`Message ${s.name}…`}
        />
    );
}

function SwitchModeNotice({ title, description, action, onSwitch }) {
    return (
        <div className="flex flex-1 items-start justify-center p-4 lg:items-center">
            <Alert className="max-w-md">
                <ArrowLeftRight />
                <AlertTitle>{title}</AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-3">
                    <span>{description}</span>
                    {action && (
                        <Button size="sm" onClick={onSwitch}>
                            {action}
                        </Button>
                    )}
                </AlertDescription>
            </Alert>
        </div>
    );
}

function PaneLoading() {
    return (
        <div className="flex-1 p-4" aria-busy="true">
            <MessagesSkeleton />
        </div>
    );
}

function PaneError({ query }) {
    return (
        <div className="flex-1 p-4">
            <ErrorState title="Could not load this conversation" error={query.error} onRetry={query.refetch} />
        </div>
    );
}
