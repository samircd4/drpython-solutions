import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAdmin } from '@/test/admin-utils';
import { api } from '@/lib/api';
import Communications from './Communications';

vi.mock('@/lib/api', () => ({
    api: {
        getMe: vi.fn(),
        getClientChatMessagesPage: vi.fn(),
        getChatTeamStats: vi.fn(),
        sendChatMessage: vi.fn(),
        sendChatMessageWithAttachment: vi.fn(),
    },
    getWebSocketUrl: (id) => `ws://test/ws/chat/${id}/`,
    getFreshAccessToken: async () => window.localStorage.getItem('access_token'),
    getFullMediaUrl: (u) => u,
}));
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
    emit(payload) {
        act(() => this.onmessage?.({ data: JSON.stringify(payload) }));
    }
}

const today = new Date();

describe('dashboard Communications (client ↔ team)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        FakeSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeSocket);
        localStorage.setItem('access_token', 'tok');
        api.getMe.mockResolvedValue({ id: 7, first_name: 'Ada', last_name: 'Lovelace', chat_thread_id: 11, avatar: null });
        api.getClientChatMessagesPage.mockResolvedValue({
            results: [
                {
                    id: 1,
                    text: 'Welcome aboard',
                    from_client: false,
                    is_read: true,
                    timestamp: today.toISOString(),
                    sender: { name: 'Sam Staff', avatar: null },
                    reply_to: null,
                },
            ],
            has_more: false,
        });
        api.getChatTeamStats.mockResolvedValue({
            team_timezone: 'Asia/Dhaka',
            client: { projects_completed: 2, active_orders: 1, total_spent_cents: 5000, timezone: null, country: null },
            seller: null,
        });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('shows the team conversation with an avatar on every message', async () => {
        renderAdmin(<Communications />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Dr.Python team' });
        expect(await within(pane).findByText('Welcome aboard')).toBeInTheDocument();
        expect(within(pane).getAllByTestId('message-avatar')[0]).toHaveTextContent('SS');
        expect(api.getClientChatMessagesPage).toHaveBeenCalledWith({ limit: 50, before: null });
    });

    it('replies to a team message with a file over REST', async () => {
        api.sendChatMessageWithAttachment.mockResolvedValue({
            id: 2,
            text: 'Here it is',
            from_client: true,
            is_read: false,
            timestamp: today.toISOString(),
            attachment: '/media/chat_attachments/brief.pdf',
            attachment_name: 'brief.pdf',
            sender: { name: 'Ada Lovelace', avatar: null },
            reply_to: { id: 1, text: 'Welcome aboard', attachment_name: null, from_client: false, sender_name: 'Sam Staff' },
        });
        renderAdmin(<Communications />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Dr.Python team' });
        await within(pane).findByText('Welcome aboard');

        await userEvent.click(within(pane).getByRole('button', { name: /^Reply to Sam Staff/ }));
        expect(within(pane).getByText('Replying to Sam Staff')).toBeInTheDocument();
        const file = new File(['%PDF'], 'brief.pdf', { type: 'application/pdf' });
        fireEvent.change(within(pane).getByTestId('chat-file-input'), { target: { files: [file] } });
        await userEvent.type(within(pane).getByRole('textbox', { name: 'Message' }), 'Here it is{Enter}');

        await waitFor(() =>
            expect(api.sendChatMessageWithAttachment).toHaveBeenCalledWith('Here it is', file, 1),
        );
        expect(await within(pane).findByRole('link', { name: /brief\.pdf/ })).toBeInTheDocument();
    });

    it('shows live team messages, typing and presence from the thread socket', async () => {
        renderAdmin(<Communications />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Dr.Python team' });
        await within(pane).findByText('Welcome aboard');
        await waitFor(() => expect(FakeSocket.instances.at(-1)?.url).toBe('ws://test/ws/chat/11/?token=tok'));
        const ws = FakeSocket.instances.at(-1);

        ws.emit({ type: 'presence', status: 'online', is_staff: true });
        expect(await within(pane).findByText('Online')).toBeInTheDocument();
        ws.emit({ type: 'typing', is_typing: true, is_staff: true });
        expect(await within(pane).findByLabelText('The team is typing')).toBeInTheDocument();
        ws.emit({
            message: {
                id: 3,
                text: 'Deploy is done',
                from_client: false,
                is_read: false,
                timestamp: today.toISOString(),
                sender: { name: 'Sam Staff', avatar: null },
            },
        });
        expect(await within(pane).findByText('Deploy is done')).toBeInTheDocument();
        expect(within(pane).queryByLabelText('The team is typing')).not.toBeInTheDocument();
    });

    it('says it is reconnecting when the socket drops, and refetches the history once back', async () => {
        renderAdmin(<Communications />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Dr.Python team' });
        await within(pane).findByText('Welcome aboard');
        await waitFor(() => expect(FakeSocket.instances).toHaveLength(1));
        act(() => FakeSocket.instances[0].onopen());
        expect(api.getClientChatMessagesPage).toHaveBeenCalledTimes(1);

        act(() => FakeSocket.instances[0].onclose({ code: 1006 }));
        expect(within(pane).getByRole('status')).toHaveTextContent('Reconnecting…');

        // Back online: retry now rather than after the backoff.
        await act(async () => window.dispatchEvent(new Event('online')));
        await waitFor(() => expect(FakeSocket.instances).toHaveLength(2));
        act(() => FakeSocket.instances[1].onopen());

        expect(within(pane).queryByRole('status')).not.toBeInTheDocument();
        // A message may have arrived while the socket was down.
        await waitFor(() => expect(api.getClientChatMessagesPage).toHaveBeenCalledTimes(2));
    });

    it('opens the team card from the header on small screens', async () => {
        renderAdmin(<Communications />);
        const pane = await screen.findByRole('region', { name: 'Conversation with Dr.Python team' });
        await userEvent.click(within(pane).getByRole('button', { name: 'Show details' }));
        const stats = await screen.findByTestId('chat-info-stats');
        expect(within(stats).getByText('Paid to date').nextSibling).toHaveTextContent('$50.00');
        expect(within(stats).getByText('Team local time').nextSibling).toHaveTextContent('GMT+6');
    });
});
