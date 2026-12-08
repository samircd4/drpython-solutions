import { act, render, renderHook, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserSocketProvider, useUserSocket } from './UserSocketProvider';
import { useTypingHeartbeat } from '@/hooks/useMemberChat';
import { queryKeys } from '@/lib/query-keys';

let me = { id: 7, is_staff: false };
vi.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: me }) }));
vi.mock('@/lib/api', () => ({
    api: {},
    getFreshAccessToken: async () => 'tok',
    getUserSocketUrl: () => 'ws://test/ws/me/',
}));
vi.mock('@/lib/chat-messages', async (orig) => ({ ...(await orig()), playNotificationSound: vi.fn() }));

class FakeSocket {
    static OPEN = 1;
    static instances = [];
    constructor(url) {
        this.url = url;
        this.readyState = 0;
        this.sent = [];
        this.send = (data) => this.sent.push(JSON.parse(data));
        this.close = vi.fn();
        FakeSocket.instances.push(this);
    }
    open() {
        this.readyState = 1;
        act(() => this.onopen?.());
    }
    frame(data) {
        act(() => this.onmessage?.({ data: JSON.stringify(data) }));
    }
}
const sock = () => FakeSocket.instances.at(-1);
const flush = () => act(async () => {});

function Probe() {
    const s = useUserSocket();
    return (
        <div>
            <span data-testid="status">{s.status}</span>
            <span data-testid="staff">{String(s.staffOnline)}</span>
            <span data-testid="online">{[...s.onlineIds].join(',')}</span>
            <span data-testid="typing">{Object.keys(s.typing).join(',')}</span>
        </div>
    );
}

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }) => (
        <QueryClientProvider client={client}>
            <UserSocketProvider>{children}</UserSocketProvider>
        </QueryClientProvider>
    );
    return { client, wrapper };
}

describe('UserSocketProvider', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        FakeSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeSocket);
        me = { id: 7, is_staff: false };
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('opens one ws/me/ socket with a fresh token and reads hello and presence', async () => {
        const { wrapper } = setup();
        render(<Probe />, { wrapper });
        await flush();
        expect(FakeSocket.instances).toHaveLength(1);
        expect(sock().url).toBe('ws://test/ws/me/?token=tok');
        sock().open();
        sock().frame({ type: 'hello', user_id: 7, staff_online: true, online_user_ids: [3], typing: { interval: 3, ttl: 6 } });
        expect(screen.getByTestId('status')).toHaveTextContent('open');
        expect(screen.getByTestId('staff')).toHaveTextContent('true');
        expect(screen.getByTestId('online')).toHaveTextContent('3');

        sock().frame({ type: 'presence', scope: 'support', status: 'offline' });
        sock().frame({ type: 'presence', user_id: 4, status: 'online' });
        sock().frame({ type: 'presence', user_id: 3, status: 'offline' });
        expect(screen.getByTestId('staff')).toHaveTextContent('false');
        expect(screen.getByTestId('online')).toHaveTextContent('4');
    });

    it('does not open a socket for staff', async () => {
        me = { id: 1, is_staff: true };
        const { wrapper } = setup();
        render(<Probe />, { wrapper });
        await flush();
        expect(FakeSocket.instances).toHaveLength(0);
        expect(screen.getByTestId('status')).toHaveTextContent('idle');
    });

    it('drops a typing indicator after expires_in without a repeat', async () => {
        const { wrapper } = setup();
        render(<Probe />, { wrapper });
        await flush();
        sock().open();
        sock().frame({ type: 'typing', thread_id: 5, is_typing: true, expires_in: 6, sender_id: 3 });
        expect(screen.getByTestId('typing')).toHaveTextContent('5');
        act(() => vi.advanceTimersByTime(4000));
        sock().frame({ type: 'typing', thread_id: 5, is_typing: true, expires_in: 6, sender_id: 3 }); // heartbeat
        act(() => vi.advanceTimersByTime(4000));
        expect(screen.getByTestId('typing')).toHaveTextContent('5');
        act(() => vi.advanceTimersByTime(2500));
        expect(screen.getByTestId('typing')).toHaveTextContent('');
    });

    it('writes messages and read receipts into the thread cache', async () => {
        const { client, wrapper } = setup();
        const key = queryKeys.member.chat.messages(5);
        client.setQueryData(key, {
            pages: [{ results: [{ id: 1, sender: { id: 7 }, is_read: false }], has_more: false }],
            pageParams: [null],
        });
        render(<Probe />, { wrapper });
        await flush();
        sock().open();
        sock().frame({ type: 'message', thread_id: 5, message: { id: 2, sender: { id: 3 }, is_read: false } });
        sock().frame({ type: 'message', thread_id: 5, message: { id: 2, sender: { id: 3 }, is_read: false } }); // dup
        expect(client.getQueryData(key).pages[0].results.map((m) => m.id)).toEqual([1, 2]);

        // The seller read my message.
        sock().frame({ type: 'read', thread_id: 5, reader_id: 3, is_staff: false });
        expect(client.getQueryData(key).pages[0].results.map((m) => m.is_read)).toEqual([true, false]);
        // I read theirs (another tab).
        sock().frame({ type: 'read', thread_id: 5, reader_id: 7, is_staff: false });
        expect(client.getQueryData(key).pages[0].results.map((m) => m.is_read)).toEqual([true, true]);
    });

    it('sends a typing heartbeat while keys keep coming, then stops', async () => {
        const { wrapper } = setup();
        const { result } = renderHook(() => useTypingHeartbeat(5), { wrapper });
        await flush();
        sock().open();
        const typingFrames = () => sock().sent.filter((f) => f.type === 'typing');

        act(() => result.current.onInput());
        act(() => result.current.onInput());
        expect(typingFrames()).toEqual([{ type: 'typing', thread_id: 5, is_typing: true }]);
        act(() => vi.advanceTimersByTime(2000));
        act(() => result.current.onInput());
        act(() => vi.advanceTimersByTime(1000)); // 3 s: still typing → repeat
        expect(typingFrames()).toHaveLength(2);
        act(() => vi.advanceTimersByTime(3000)); // no input for 3 s → stopped
        expect(typingFrames().at(-1)).toEqual({ type: 'typing', thread_id: 5, is_typing: false });
        const count = typingFrames().length;
        act(() => vi.advanceTimersByTime(9000));
        expect(typingFrames()).toHaveLength(count);
    });
});
