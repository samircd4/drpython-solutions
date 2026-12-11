import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAdmin } from '@/test/admin-utils';
import { api } from '@/lib/api';
import MessagesTab from './MessagesTab';

let params = new URLSearchParams();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace }),
    usePathname: () => '/dashboard/comms',
    useSearchParams: () => params,
}));
const handleSwitchRole = vi.fn();
let currentUser;
vi.mock('@/hooks/useDashboard', () => ({ default: () => ({ currentUser, handleSwitchRole }) }));
vi.mock('@/lib/api', () => ({
    api: {
        getMemberChatSupport: vi.fn(),
        getMemberChatThreads: vi.fn(),
        getMemberChatMessagesPage: vi.fn(),
        sendMemberChatMessage: vi.fn(),
        sendMemberSupportMessage: vi.fn(),
        markMemberChatRead: vi.fn(),
        getChatSeller: vi.fn(),
        sendChatSellerMessage: vi.fn(),
        getChatTeamStats: vi.fn(),
        getChatPeer: vi.fn(),
        requestChatSupport: vi.fn(),
        cancelChatSupport: vi.fn(),
    },
    getFullMediaUrl: (u) => u,
}));
vi.mock('@/lib/chat-messages', async (orig) => ({ ...(await orig()), playNotificationSound: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const now = new Date().toISOString();
const row = {
    id: 5,
    kind: 'direct',
    other: { user_id: 3, role: 'seller', name: 'Ana Seller', avatar: null, seller_id: 'SLR-001', seller_slug: 'ana' },
    unread_count: 2,
    last_message: { text: 'Ready when you are', timestamp: now, sender_role: 'seller', from_me: false, is_read: false },
    updated_at: now,
};
const message = (id, senderId, text, isRead = false) => ({
    id,
    text,
    is_read: isRead,
    timestamp: now,
    from_client: true,
    sender_role: senderId === 7 ? 'client' : 'seller',
    sender: { id: senderId, name: senderId === 7 ? 'Ada L.' : 'Ana Seller', avatar: null },
    reply_to: null,
});

describe('MessagesTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        params = new URLSearchParams();
        currentUser = { id: 7, first_name: 'Ada', last_name: 'Lovelace', avatar: null, is_seller: false };
        api.getMemberChatSupport.mockResolvedValue({ thread_id: 11, unread_count: 1, last_message: null, staff_online: false });
        api.getMemberChatThreads.mockResolvedValue([row]);
        api.getMemberChatMessagesPage.mockResolvedValue({
            results: [message(1, 7, 'Hi Ana', true), message(2, 3, 'Ready when you are')],
            has_more: false,
        });
        api.markMemberChatRead.mockResolvedValue({ marked_read: 1 });
        api.getChatTeamStats.mockResolvedValue({ team_timezone: 'UTC', client: null, seller: null });
        api.getChatPeer.mockResolvedValue({
            role: 'seller', name: 'Ana Seller', avatar: null, country: null, timezone: 'Europe/Berlin', joined_at: now, user_id: 3,
            seller: { id: 'SLR-001', slug: 'ana', headline: 'Python scraping', level: 'Level 2 Seller', rating: 4.8, reviews_count: 12 },
            orders: {
                active: [{ id: 'PRJ-1', title: 'Price scraper', status: 'active', value: '1000.00', paid_amount: '400.00', deadline: '2026-12-31' }],
                past: [{ id: 'PRJ-2', title: 'Old ETL', status: 'completed', value: '500.00', paid_amount: '500.00', deadline: null }],
            },
        });
    });

    it('shows Sellers and Dr Python Support with unread counts, and opens a conversation', async () => {
        renderAdmin(<MessagesTab />);
        expect(screen.getByRole('tab', { name: /Sellers/ })).toHaveAttribute('aria-selected', 'true');
        const supportTab = screen.getByRole('tab', { name: /Dr Python Support/ });
        await waitFor(() => expect(supportTab).toHaveTextContent('Dr Python Support1 unread'));
        const item = await screen.findByRole('button', { name: /Ana Seller/ });
        expect(within(item).getByText('Ready when you are')).toBeInTheDocument();
        await userEvent.click(item);
        expect(replace).toHaveBeenCalledWith('/dashboard/comms?thread=5', { scroll: false });
    });

    it('seller mode lists clients', async () => {
        renderAdmin(<MessagesTab isSellerMode />);
        expect(screen.getByRole('tab', { name: /Clients/ })).toBeInTheDocument();
        await waitFor(() => expect(api.getMemberChatThreads).toHaveBeenCalledWith('seller'));
    });

    it('opens ?thread=, shows the review notice and marks it read', async () => {
        params = new URLSearchParams('thread=5');
        renderAdmin(<MessagesTab />);
        expect(await screen.findByText('Ready when you are', { selector: 'p, span, div' })).toBeInTheDocument();
        expect(screen.getByText(/may review conversations to resolve disputes/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'View profile' })).toHaveAttribute('href', '/sellers/ana');
        await waitFor(() => expect(api.markMemberChatRead).toHaveBeenCalledWith('client', 5));
    });

    it('shows the other side and the orders between you in the details panel', async () => {
        params = new URLSearchParams('thread=5');
        renderAdmin(<MessagesTab />);
        await userEvent.click(await screen.findByRole('button', { name: 'Show details' }));
        const dialog = await screen.findByRole('dialog', { name: 'About Ana Seller' });
        await waitFor(() => expect(api.getChatPeer).toHaveBeenCalledWith('client', 5));
        expect(await within(dialog).findByText('Python scraping')).toBeInTheDocument();
        expect(within(dialog).getByText('4.8')).toBeInTheDocument();
        expect(within(dialog).getByRole('link', { name: /Price scraper/ })).toHaveAttribute('href', '/dashboard/projects/PRJ-1');
        expect(within(dialog).getByText('$400/$1,000')).toBeInTheDocument();
        expect(within(dialog).getByText('Past (1)')).toBeInTheDocument();
    });

    it('sends in an open conversation through the thread endpoint', async () => {
        params = new URLSearchParams('thread=5');
        api.sendMemberChatMessage.mockResolvedValue(message(3, 7, 'Great'));
        renderAdmin(<MessagesTab />);
        const box = await screen.findByPlaceholderText('Write a message…');
        await userEvent.type(box, 'Great{Enter}');
        await waitFor(() =>
            expect(api.sendMemberChatMessage).toHaveBeenCalledWith('client', 5, { text: 'Great', file: null, replyTo: null }),
        );
    });

    it('starts a conversation with a seller from ?seller=', async () => {
        params = new URLSearchParams('seller=SLR-002');
        api.getChatSeller.mockResolvedValue({
            seller: { seller_id: 'SLR-002', seller_slug: 'bo', user_id: 9, name: 'Bo Builder', avatar: null },
            thread_id: null,
        });
        api.sendChatSellerMessage.mockResolvedValue({ thread_id: 44, message: message(9, 7, 'Hello Bo') });
        renderAdmin(<MessagesTab />);
        expect(await screen.findByText('Write to Bo Builder')).toBeInTheDocument();
        await userEvent.type(screen.getByPlaceholderText('Message Bo Builder…'), 'Hello Bo{Enter}');
        await waitFor(() =>
            expect(api.sendChatSellerMessage).toHaveBeenCalledWith('SLR-002', { text: 'Hello Bo', file: null, replyTo: null }),
        );
        await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/comms?thread=44', { scroll: false }));
    });

    it('opens the existing conversation when there already is one with that seller', async () => {
        params = new URLSearchParams('seller=ana');
        api.getChatSeller.mockResolvedValue({ seller: { name: 'Ana Seller', user_id: 3 }, thread_id: 5 });
        renderAdmin(<MessagesTab />);
        await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/comms?thread=5', { scroll: false }));
    });

    it('asks a seller-mode user to switch before writing to a seller', async () => {
        params = new URLSearchParams('seller=ana');
        renderAdmin(<MessagesTab isSellerMode />);
        await userEvent.click(screen.getByRole('button', { name: 'Switch to client mode' }));
        expect(handleSwitchRole).toHaveBeenCalledWith('buyer');
        expect(api.getChatSeller).not.toHaveBeenCalled();
    });

    it('writes to the team in the support tab, creating the thread with the first message', async () => {
        params = new URLSearchParams('view=support');
        api.getMemberChatSupport.mockResolvedValue({ thread_id: null, unread_count: 0, last_message: null, staff_online: true });
        api.sendMemberSupportMessage.mockResolvedValue({ thread_id: 11, message: message(4, 7, 'Hi team') });
        renderAdmin(<MessagesTab />);
        expect(await screen.findByText('No messages yet')).toBeInTheDocument();
        expect(screen.getByText('Online')).toBeInTheDocument();
        await userEvent.type(screen.getByPlaceholderText('Message the team…'), 'Hi team{Enter}');
        await waitFor(() =>
            expect(api.sendMemberSupportMessage).toHaveBeenCalledWith('client', { text: 'Hi team', file: null, replyTo: null }),
        );
    });
    it('asks Dr Python Support to join with an optional reason', async () => {
        params = new URLSearchParams('thread=5');
        api.requestChatSupport.mockResolvedValue({ support: { status: 'pending', requested_by_id: 7 } });
        renderAdmin(<MessagesTab />);
        await userEvent.click(await screen.findByRole('button', { name: 'Ask support to join' }));
        const dialog = await screen.findByRole('dialog', { name: 'Ask Dr Python Support to join?' });
        await userEvent.type(within(dialog).getByLabelText(/What do you need help with/), 'Wrong files delivered');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Ask support to join' }));
        await waitFor(() => expect(api.requestChatSupport).toHaveBeenCalledWith('client', 5, 'Wrong files delivered'));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('rejects a reason over 500 characters without calling the API', async () => {
        params = new URLSearchParams('thread=5');
        renderAdmin(<MessagesTab />);
        await userEvent.click(await screen.findByRole('button', { name: 'Ask support to join' }));
        const dialog = await screen.findByRole('dialog');
        const box = within(dialog).getByLabelText(/What do you need help with/);
        box.removeAttribute('maxlength');
        await userEvent.click(box);
        await userEvent.paste('x'.repeat(501));
        await userEvent.click(within(dialog).getByRole('button', { name: 'Ask support to join' }));
        expect(await within(dialog).findByText('Keep it under 500 characters.')).toBeInTheDocument();
        expect(api.requestChatSupport).not.toHaveBeenCalled();
    });

    it('shows a pending request: the asker can cancel it, the other side cannot', async () => {
        params = new URLSearchParams('thread=5');
        api.getMemberChatThreads.mockResolvedValue([{ ...row, support: { status: 'pending', requested_by_id: 7 } }]);
        api.cancelChatSupport.mockResolvedValue({ support: null });
        renderAdmin(<MessagesTab />);
        expect(await screen.findByText(/You asked Dr Python Support to join/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Cancel request' }));
        await waitFor(() => expect(api.cancelChatSupport).toHaveBeenCalledWith('client', 5));
    });

    it("shows the other side's request without a cancel button", async () => {
        params = new URLSearchParams('thread=5');
        api.getMemberChatThreads.mockResolvedValue([{ ...row, support: { status: 'pending', requested_by_id: 3 } }]);
        renderAdmin(<MessagesTab />);
        expect(await screen.findByText(/The seller asked Dr Python Support to join/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Ask support to join' })).not.toBeInTheDocument();
    });

    it('shows support in the conversation, tags its messages and shows system notices as lines', async () => {
        params = new URLSearchParams('thread=5');
        api.getMemberChatThreads.mockResolvedValue([{ ...row, support: { status: 'joined', requested_by_id: 7 } }]);
        api.getMemberChatMessagesPage.mockResolvedValue({
            results: [
                { ...message(1, null, 'Dr Python Support joined the conversation.'), sender_role: 'system', sender: { id: null, name: 'Dr Python', avatar: null } },
                { ...message(2, 50, 'Hello both'), sender_role: 'staff', from_client: false, sender: { id: 50, name: 'Sam', avatar: null } },
            ],
            has_more: false,
        });
        renderAdmin(<MessagesTab />);
        expect(await screen.findByText('Dr Python Support is in this conversation.')).toBeInTheDocument();
        const notice = await screen.findByText('Dr Python Support joined the conversation.');
        expect(notice.closest('li')).not.toHaveAttribute('id');
        expect(screen.getByText('Hello both').closest('li')).toHaveTextContent('Dr Python Support');
    });
});
