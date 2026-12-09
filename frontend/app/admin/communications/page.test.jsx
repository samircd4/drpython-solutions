import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import AdminCommunicationsPage from './page';

// useSearchParams that follows history.pushState / replaceState, like Next does.
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());
vi.mock('next/navigation', () => ({
    useSearchParams: () =>
        new URLSearchParams(
            useSyncExternalStore(
                (fn) => {
                    listeners.add(fn);
                    return () => listeners.delete(fn);
                },
                () => window.location.search,
            ),
        ),
}));
vi.mock('@/lib/api', () => ({
    api: {
        getMe: vi.fn(),
        getAdminClients: vi.fn(),
        getAdminSellers: vi.fn(),
        getGuestSessions: vi.fn(),
        getGuestSessionDetail: vi.fn(),
        getAdminChatMessagesPage: vi.fn(),
        getChatPeerStats: vi.fn(),
        getAdminDirectConversations: vi.fn(),
        getAdminDirectMessagesPage: vi.fn(),
        joinAdminDirectConversation: vi.fn(),
        resolveAdminDirectConversation: vi.fn(),
        sendAdminDirectMessage: vi.fn(),
        sendChatMessage: vi.fn(),
        sendAdminChatMessageWithAttachment: vi.fn(),
        sendGuestReply: vi.fn(),
        markGuestSessionRead: vi.fn(),
        deleteAdminChatThread: vi.fn(),
        deleteGuestSession: vi.fn(),
    },
    getWebSocketUrl: (id) => `ws://test/ws/chat/${id}/`,
    getFreshAccessToken: async () => window.localStorage.getItem('access_token'),
    getGuestWatchWebSocketUrl: () => 'ws://test/ws/guest-watch/',
    getFullMediaUrl: (u) => u,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/chat-messages', async (orig) => ({ ...(await orig()), playNotificationSound: vi.fn() }));

class FakeSocket {
    static OPEN = 1;
    static instances = [];
    constructor(url) {
        this.url = url;
        this.readyState = 1;
        this.sent = [];
        this.send = (data) => this.sent.push(JSON.parse(data));
        this.close = vi.fn();
        FakeSocket.instances.push(this);
    }
    /** Deliver a server frame. */
    emit(payload) {
        act(() => this.onmessage?.({ data: JSON.stringify(payload) }));
    }
}
const watchSocket = () => FakeSocket.instances.findLast((s) => s.url.includes('guest-watch'));

const today = new Date();
const yesterday = new Date(Date.now() - 86_400_000);

const client = (over) => ({
    id: 'CLT-001',
    user_id: 7,
    chat_thread_id: 11,
    full_name: 'Ada Lovelace',
    email: 'ada@example.test',
    unread_count: 0,
    is_online: true,
    last_message: { text: 'See you', timestamp: today.toISOString(), from_client: true, is_read: true },
    ...over,
});

function go(query) {
    window.history.replaceState(null, '', `/admin/communications${query}`);
}

describe('admin communications inbox', () => {
    const { pushState, replaceState } = window.history;

    beforeEach(() => {
        vi.clearAllMocks();
        FakeSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeSocket);
        localStorage.setItem('access_token', 'tok');
        window.history.pushState = (...args) => {
            pushState.apply(window.history, args);
            notify();
        };
        window.history.replaceState = (...args) => {
            replaceState.apply(window.history, args);
            notify();
        };
        go('');
        api.getMe.mockResolvedValue({ id: 1, is_staff: true });
        api.getAdminClients.mockResolvedValue([
            client(),
            client({ id: 'CLT-002', user_id: 8, chat_thread_id: 12, full_name: 'Grace Hopper', last_message: null }),
        ]);
        api.getAdminSellers.mockResolvedValue([
            client({ id: 'SLR-001', user_id: 9, chat_thread_id: 13, full_name: 'Linus Seller' }),
        ]);
        api.getGuestSessions.mockResolvedValue([
            { id: 'aaaa1111-2222', name: 'Guest', email: null, is_online: true, unread_count: 2, last_message: null },
        ]);
        api.getAdminDirectConversations.mockResolvedValue([
            {
                id: 40,
                client: { user_id: 7, name: 'Ada Lovelace', username: 'ada', email: 'ada@example.test', avatar: null, profile_id: 'CLT-001' },
                seller: { user_id: 9, name: 'Linus Studio', username: 'linus', email: 'linus@example.test', avatar: null, profile_id: 'SLR-001' },
                message_count: 2,
                last_message: { text: 'Sure, tell me more.', timestamp: today.toISOString(), sender_role: 'seller' },
            },
        ]);
        api.getAdminDirectMessagesPage.mockResolvedValue({
            results: [
                { id: 21, text: 'Can you build a scraper?', sender_role: 'client', from_client: true, is_read: false, timestamp: today.toISOString(), sender: { id: 7, name: 'Ada Lovelace', avatar: null } },
                { id: 22, text: 'Sure, tell me more.', sender_role: 'seller', from_client: true, is_read: false, timestamp: today.toISOString(), sender: { id: 9, name: 'Linus Studio', avatar: null } },
            ],
            has_more: false,
        });
        api.getAdminChatMessagesPage.mockResolvedValue({
            results: [
                { id: 1, text: 'Hello from yesterday', from_client: true, is_read: true, timestamp: yesterday.toISOString() },
                { id: 2, text: 'And today', from_client: true, is_read: true, timestamp: today.toISOString() },
            ],
            has_more: false,
        });
    });

    afterEach(() => {
        window.history.pushState = pushState;
        window.history.replaceState = replaceState;
        vi.unstubAllGlobals();
    });

    it('lists clients and filters them by search', async () => {
        renderAdmin(<AdminCommunicationsPage />);
        expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
        expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
        await userEvent.type(screen.getByRole('searchbox', { name: /search clients/i }), 'grace');
        expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();
        expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    });

    it('opens a conversation from the list, with a separator for each day', async () => {
        renderAdmin(<AdminCommunicationsPage />);
        await userEvent.click(await screen.findByRole('button', { name: /^Ada Lovelace/ }));
        expect(window.location.search).toBe('?tab=clients&id=CLT-001');
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        expect(await within(pane).findByText('Hello from yesterday')).toBeInTheDocument();
        expect(within(pane).getByText('Yesterday')).toBeInTheDocument();
        expect(within(pane).getByText('Today')).toBeInTheDocument();
        expect(api.getAdminChatMessagesPage).toHaveBeenCalledWith(11, { limit: 50, before: null });
        expect(within(pane).queryByRole('button', { name: /load older/i })).not.toBeInTheDocument();
    });

    it('opens the old ?seller= deep link on the Sellers tab and rewrites the URL', async () => {
        go('?seller=SLR-001');
        renderAdmin(<AdminCommunicationsPage />);
        expect(await screen.findByRole('region', { name: 'Conversation with Linus Seller' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /sellers/i })).toHaveAttribute('aria-selected', 'true');
        await waitFor(() => expect(window.location.search).toBe('?tab=sellers&id=SLR-001'));
    });

    it('updates a row live when a client message arrives on the watch socket', async () => {
        renderAdmin(<AdminCommunicationsPage />);
        await screen.findByText('Grace Hopper');
        await waitFor(() => expect(watchSocket()).toBeDefined());
        watchSocket().emit({
            type: 'client_message',
            client_id: 8,
            message: { id: 50, text: 'Are you there?', from_client: true, is_read: false, timestamp: today.toISOString() },
        });
        // Query notifications are batched, so wait for the re-render.
        expect(await screen.findByText('Are you there?')).toBeInTheDocument();
        const row = screen.getByRole('button', { name: /^Grace Hopper/ });
        expect(within(row).getByText('Are you there?')).toBeInTheDocument();
        expect(within(row).getByText((_, el) => el.textContent === '1 unread')).toBeInTheDocument();
        // Moved to the top of the list.
        expect(screen.getAllByRole('button', { name: /^(Grace Hopper|Ada Lovelace)/ })[0]).toBe(row);
    });

    it('sends a reply to a client over REST', async () => {
        api.sendChatMessage.mockResolvedValue({
            id: 3,
            text: 'Hi Ada',
            from_client: false,
            is_read: false,
            timestamp: today.toISOString(),
        });
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        await within(pane).findByText('And today');
        await userEvent.type(within(pane).getByRole('textbox', { name: 'Message' }), 'Hi Ada{Enter}');
        await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledWith(11, 'Hi Ada', true, null));
        expect(await within(pane).findByText('Hi Ada')).toBeInTheDocument();
    });

    it('replies to a specific message: quote bar, reply_to sent, quote shown on the new message', async () => {
        api.sendChatMessage.mockResolvedValue({
            id: 4,
            text: 'Yes, today works',
            from_client: false,
            is_read: false,
            timestamp: today.toISOString(),
            sender: { name: 'Admin Test', avatar: null },
            reply_to: { id: 2, text: 'And today', attachment_name: null, from_client: true, sender_name: 'Ada Lovelace' },
        });
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        await within(pane).findByText('And today');

        await userEvent.click(within(pane).getByRole('button', { name: /^Reply to .*And today/ }));
        const bar = within(pane).getByTestId('reply-bar');
        expect(within(bar).getByText('Replying to Ada Lovelace')).toBeInTheDocument();

        // The reply box has the focus, so typing goes straight in.
        await userEvent.keyboard('Yes, today works{Enter}');
        await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledWith(11, 'Yes, today works', true, 2));
        expect(within(pane).queryByTestId('reply-bar')).not.toBeInTheDocument();
        // The saved reply quotes the original and can jump to it.
        const quote = await within(pane).findByRole('button', { name: /Replying to \(go to message\)/ });
        expect(within(quote).getByText('Ada Lovelace')).toBeInTheDocument();
    });

    it('cancels a reply with Escape', async () => {
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        await within(pane).findByText('And today');
        await userEvent.click(within(pane).getByRole('button', { name: /^Reply to .*And today/ }));
        expect(within(pane).getByTestId('reply-bar')).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        expect(within(pane).queryByTestId('reply-bar')).not.toBeInTheDocument();
    });

    it('shows the client info card with their stats from peer-stats', async () => {
        api.getChatPeerStats.mockResolvedValue({
            user_id: 7,
            name: 'Ada Lovelace',
            email: 'ada@example.test',
            joined_at: '2026-01-05T10:00:00Z',
            client: {
                id: 1,
                projects_created: 4,
                projects_completed: 2,
                active_orders: 1,
                total_spent_cents: 125050,
                timezone: 'Asia/Dhaka',
                country: 'Bangladesh',
            },
            seller: null,
        });
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        // Narrow screen: the card is closed until the header button opens it as a sheet.
        expect(screen.queryByTestId('chat-info-stats')).not.toBeInTheDocument();
        await userEvent.click(within(pane).getByRole('button', { name: 'Show details' }));
        const stats = await screen.findByTestId('chat-info-stats');
        expect(api.getChatPeerStats).toHaveBeenCalledWith('CLT-001');
        expect(within(stats).getByText('Projects created').nextSibling).toHaveTextContent('4');
        expect(within(stats).getByText('Total spent').nextSibling).toHaveTextContent('$1,250.50');
        expect(within(stats).getByText('Country').nextSibling).toHaveTextContent('Bangladesh');
        expect(screen.getByRole('link', { name: /view projects/i })).toHaveAttribute(
            'href',
            '/admin/projects?client=CLT-001',
        );
    });

    it('loads older messages above the first page', async () => {
        api.getAdminChatMessagesPage.mockImplementation(async (_id, { before }) =>
            before == null
                ? {
                      results: [{ id: 5, text: 'Newest page', from_client: true, is_read: true, timestamp: today.toISOString() }],
                      has_more: true,
                  }
                : {
                      results: [{ id: 4, text: 'An older one', from_client: true, is_read: true, timestamp: today.toISOString() }],
                      has_more: false,
                  },
        );
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        await within(pane).findByText('Newest page');
        await userEvent.click(within(pane).getByRole('button', { name: /load older messages/i }));
        expect(await within(pane).findByText('An older one')).toBeInTheDocument();
        expect(api.getAdminChatMessagesPage).toHaveBeenLastCalledWith(11, { limit: 50, before: 5 });
        // Oldest first on screen, and no more pages to load.
        const texts = within(pane).getAllByText(/Newest page|An older one/).map((el) => el.textContent);
        expect(texts).toEqual(['An older one', 'Newest page']);
        expect(within(pane).queryByRole('button', { name: /load older messages/i })).not.toBeInTheDocument();
    });

    it('adds a live message from the thread socket to the newest page', async () => {
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        await within(pane).findByText('And today');
        const threadSocket = FakeSocket.instances.find((s) => s.url.includes('/ws/chat/11/'));
        threadSocket.emit({
            message: { id: 77, text: 'Live hello', from_client: true, is_read: false, timestamp: today.toISOString() },
        });
        expect(await within(pane).findByText('Live hello')).toBeInTheDocument();
        // The same message again (REST echo) isn't shown twice.
        threadSocket.emit({
            message: { id: 77, text: 'Live hello', from_client: true, is_read: false, timestamp: today.toISOString() },
        });
        await waitFor(() => expect(within(pane).getAllByText('Live hello')).toHaveLength(1));
    });

    it('says it is reconnecting when a socket drops, and refetches what it may have missed', async () => {
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        await within(pane).findByText('And today');
        const sockets = () => ({
            watch: FakeSocket.instances.findLast((s) => s.url.includes('guest-watch')),
            thread: FakeSocket.instances.findLast((s) => s.url.includes('/ws/chat/11/')),
        });
        await waitFor(() => expect(sockets().thread).toBeDefined());
        act(() => {
            sockets().watch.onopen?.();
            sockets().thread.onopen?.();
        });
        const listLoads = api.getAdminClients.mock.calls.length;
        const historyLoads = api.getAdminChatMessagesPage.mock.calls.length;

        // Either socket down means this pane may be stale.
        act(() => sockets().watch.onclose({ code: 1006 }));
        expect(within(pane).getByRole('status')).toHaveTextContent('Reconnecting…');
        act(() => sockets().thread.onclose({ code: 1006 }));

        const before = FakeSocket.instances.length;
        await act(async () => window.dispatchEvent(new Event('online')));
        await waitFor(() => expect(FakeSocket.instances.length).toBe(before + 2));
        act(() => {
            sockets().watch.onopen();
            sockets().thread.onopen();
        });

        expect(within(pane).queryByRole('status')).not.toBeInTheDocument();
        await waitFor(() => expect(api.getAdminClients.mock.calls.length).toBeGreaterThan(listLoads));
        await waitFor(() => expect(api.getAdminChatMessagesPage.mock.calls.length).toBeGreaterThan(historyLoads));
    });

    it('replies to a visitor', async () => {
        api.getGuestSessionDetail.mockResolvedValue({
            id: 'aaaa1111-2222',
            messages: [{ id: 9, text: 'Do you scrape Amazon?', from_guest: true, is_read: false, timestamp: today.toISOString() }],
        });
        api.sendGuestReply.mockResolvedValue({ id: 10, text: 'We do', from_guest: false, is_read: false, timestamp: today.toISOString() });
        go('?tab=visitors&id=aaaa1111-2222');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Visitor aaaa1111' });
        await within(pane).findByText('Do you scrape Amazon?');
        // No file picker for visitors.
        expect(within(pane).queryByRole('button', { name: /attach/i })).not.toBeInTheDocument();
        await userEvent.type(within(pane).getByRole('textbox', { name: 'Message' }), 'We do{Enter}');
        await waitFor(() => expect(api.sendGuestReply).toHaveBeenCalledWith('aaaa1111-2222', 'We do'));
        // Opening the session told the visitor it was read.
        expect(watchSocket().sent).toContainEqual({ type: 'read_receipt', session_id: 'aaaa1111-2222' });
    });

    it('shows a visitor card that follows the visitor from page to page', async () => {
        api.getGuestSessions.mockResolvedValue([
            {
                id: 'aaaa1111-2222',
                name: 'Guest',
                email: null,
                page_url: 'https://example.com/services',
                timezone: 'Asia/Dhaka',
                country: '',
                is_online: true,
                unread_count: 0,
                last_message: null,
                created_at: '2026-12-01T10:00:00Z',
                updated_at: '2026-12-01T10:05:00Z',
            },
        ]);
        api.getGuestSessionDetail.mockResolvedValue({ id: 'aaaa1111-2222', messages: [] });
        go('?tab=visitors&id=aaaa1111-2222');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Visitor aaaa1111' });
        // Visitor chats have no replies.
        expect(within(pane).queryByRole('button', { name: /^Reply to/ })).not.toBeInTheDocument();
        await userEvent.click(within(pane).getByRole('button', { name: 'Show details' }));
        const stats = await screen.findByTestId('chat-info-stats');
        const value = (label) => within(stats).getByText(label).nextSibling;
        expect(within(value('Current page')).getByRole('link', { name: '/services' })).toHaveAttribute(
            'href',
            'https://example.com/services',
        );
        expect(value('Local time')).toHaveTextContent('GMT+6');
        // Unknown details are a dash, not a guess.
        expect(value('Country')).toHaveTextContent('—');
        expect(value('Email')).toHaveTextContent('—');
        expect(within(stats).queryByText('Total spent')).not.toBeInTheDocument();

        watchSocket().emit({
            type: 'identify',
            session_id: 'aaaa1111-2222',
            page_url: 'https://example.com/pricing',
            country: 'Bangladesh',
        });
        expect(await within(stats).findByRole('link', { name: '/pricing' })).toBeInTheDocument();
        expect(value('Country')).toHaveTextContent('Bangladesh');
    });

    it('deletes a client thread by its thread id after confirming', async () => {
        api.deleteAdminChatThread.mockResolvedValue({ deleted: true });
        renderAdmin(<AdminCommunicationsPage />);
        await userEvent.click(await screen.findByRole('button', { name: 'Actions for Ada Lovelace' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: /delete conversation/i }));
        const dialog = await screen.findByRole('alertdialog');
        await userEvent.click(within(dialog).getByRole('button', { name: /delete conversation/i }));
        await waitFor(() => expect(api.deleteAdminChatThread).toHaveBeenCalledWith(11));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
        // The client stays in the list, now without a conversation (and so without a Delete menu).
        expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Actions for Ada Lovelace' })).not.toBeInTheDocument();
    });

    it('tags each support message with the role it was sent in', async () => {
        api.getAdminChatMessagesPage.mockResolvedValue({
            results: [
                { id: 1, text: 'Asking as a buyer', from_client: true, sender_role: 'client', is_read: true, timestamp: today.toISOString() },
                { id: 2, text: 'Now as a seller', from_client: true, sender_role: 'seller', is_read: true, timestamp: today.toISOString() },
                { id: 3, text: 'Team reply', from_client: false, sender_role: 'staff', is_read: true, timestamp: today.toISOString() },
            ],
            has_more: false,
        });
        go('?tab=clients&id=CLT-001');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Ada Lovelace' });
        const row = async (text) => (await within(pane).findByText(text)).closest('li');
        expect(await row('Asking as a buyer')).toHaveTextContent('Sent as Client');
        expect(await row('Now as a seller')).toHaveTextContent('Sent as Seller');
        expect(await row('Team reply')).not.toHaveTextContent('Sent as');
    });

    it('shows client and seller conversations read-only on the Direct tab', async () => {
        renderAdmin(<AdminCommunicationsPage />);
        await userEvent.click(await screen.findByRole('tab', { name: /direct/i }));
        expect(window.location.search).toBe('?tab=direct');
        await userEvent.click(await screen.findByRole('button', { name: /Ada Lovelace ↔ Linus Studio/ }));
        expect(window.location.search).toBe('?tab=direct&id=40');
        const pane = await screen.findByRole('region', { name: 'Conversation between Ada Lovelace and Linus Studio' });
        const fromClient = (await within(pane).findByText('Can you build a scraper?')).closest('li');
        expect(fromClient).toHaveTextContent('Sent as Client');
        expect(within(pane).getByText('Sure, tell me more.').closest('li')).toHaveTextContent('Sent as Seller');
        expect(api.getAdminDirectMessagesPage).toHaveBeenCalledWith(40, { limit: 50, before: null });
        // Read-only: no composer, no reply buttons, no delete; a note says why.
        expect(within(pane).queryByRole('textbox')).not.toBeInTheDocument();
        expect(within(pane).queryByRole('button', { name: /^reply to/i })).not.toBeInTheDocument();
        expect(within(pane).queryByRole('button', { name: /actions for/i })).not.toBeInTheDocument();
        expect(within(pane).getByRole('note')).toHaveTextContent(/read-only/i);
        // Nothing marks it read and no thread socket opens for it.
        expect(FakeSocket.instances.some((s) => s.url.includes('/ws/chat/40/'))).toBe(false);
    });

    const pendingRow = (status = 'pending') => ({
        id: 40,
        client: { user_id: 7, name: 'Ada Lovelace', username: 'ada', email: 'ada@example.test', avatar: null, profile_id: 'CLT-001' },
        seller: { user_id: 9, name: 'Linus Studio', username: 'linus', email: 'linus@example.test', avatar: null, profile_id: 'SLR-001' },
        message_count: 2,
        last_message: { text: 'Sure, tell me more.', timestamp: today.toISOString(), sender_role: 'seller' },
        support: { id: 1, status, requested_by_id: 7, requested_by_role: 'client', reason: 'Wrong files delivered' },
    });

    it('flags a support request on the Direct tab and lets staff join it', async () => {
        api.getAdminDirectConversations.mockResolvedValue([pendingRow()]);
        api.joinAdminDirectConversation.mockResolvedValue({ support: { status: 'joined' } });
        go('?tab=direct&id=40');
        renderAdmin(<AdminCommunicationsPage />);
        // The tab counts it and the row is badged.
        await waitFor(() => expect(screen.getByRole('tab', { name: /direct/i })).toHaveTextContent('1 unread'));
        expect(within(screen.getByRole('button', { name: /Ada Lovelace ↔ Linus Studio/ })).getByText('Needs support')).toBeInTheDocument();
        const pane = await screen.findByRole('region', { name: 'Conversation between Ada Lovelace and Linus Studio' });
        expect(within(pane).getByText('The client asked Dr Python Support to join')).toBeInTheDocument();
        expect(within(pane).getByText(/Wrong files delivered/)).toBeInTheDocument();
        expect(within(pane).queryByRole('textbox')).not.toBeInTheDocument();
        await userEvent.click(within(pane).getByRole('button', { name: 'Join conversation' }));
        await waitFor(() => expect(api.joinAdminDirectConversation).toHaveBeenCalledWith(40));
    });

    it('writes as Dr Python Support once joined, and marks it resolved', async () => {
        api.getAdminDirectConversations.mockResolvedValue([pendingRow('joined')]);
        api.sendAdminDirectMessage.mockResolvedValue({
            id: 23, text: 'Hello both', sender_role: 'staff', from_client: false, is_read: false,
            timestamp: today.toISOString(), sender: { id: 1, name: 'Sam Staff', avatar: null },
        });
        api.resolveAdminDirectConversation.mockResolvedValue({ support: null });
        go('?tab=direct&id=40');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation between Ada Lovelace and Linus Studio' });
        const box = await within(pane).findByPlaceholderText('Message both as Dr Python Support…');
        await userEvent.type(box, 'Hello both{Enter}');
        await waitFor(() =>
            expect(api.sendAdminDirectMessage).toHaveBeenCalledWith(40, { text: 'Hello both', file: null, replyTo: null }),
        );
        expect((await within(pane).findByText('Hello both')).closest('li')).toHaveTextContent('Dr Python Support');

        await userEvent.click(within(pane).getByRole('button', { name: /mark resolved/i }));
        const confirm = await screen.findByRole('alertdialog', { name: 'Mark this as resolved?' });
        await userEvent.click(within(confirm).getByRole('button', { name: 'Mark resolved' }));
        await waitFor(() => expect(api.resolveAdminDirectConversation).toHaveBeenCalledWith(40));
    });

    it('follows a conversation with an open request live on the watch socket', async () => {
        api.getAdminDirectConversations.mockResolvedValue([pendingRow('joined')]);
        go('?tab=direct&id=40');
        renderAdmin(<AdminCommunicationsPage />);
        const pane = await screen.findByRole('region', { name: 'Conversation between Ada Lovelace and Linus Studio' });
        await within(pane).findByText('Sure, tell me more.');
        await waitFor(() => expect(watchSocket()).toBeTruthy());
        watchSocket().emit({
            type: 'direct_message',
            thread_id: 40,
            message: { id: 30, text: 'Thanks for joining', sender_role: 'client', from_client: true, is_read: false, timestamp: today.toISOString(), sender: { id: 7, name: 'Ada Lovelace', avatar: null } },
        });
        expect(await within(pane).findByText('Thanks for joining')).toBeInTheDocument();
    });

    it('searches direct conversations by either side', async () => {
        go('?tab=direct');
        renderAdmin(<AdminCommunicationsPage />);
        const search = await screen.findByRole('searchbox', { name: /search client and seller/i });
        await userEvent.type(search, 'SLR-001');
        expect(screen.getByRole('button', { name: /Ada Lovelace ↔ Linus Studio/ })).toBeInTheDocument();
        await userEvent.clear(search);
        await userEvent.type(search, 'nobody');
        expect(screen.getByText('No matches for "nobody"')).toBeInTheDocument();
    });

    it('shows the error state with Retry', async () => {
        api.getAdminClients.mockRejectedValue(new Error('Boom'));
        renderAdmin(<AdminCommunicationsPage />);
        expect(await screen.findByText('Boom')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });
});
