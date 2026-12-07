import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { api } from '@/lib/api';
import useBuyerCommsUnread from './useBuyerCommsUnread';

vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));
vi.mock('@/lib/api', () => ({
    api: { getChatMessages: vi.fn() },
    getWebSocketUrl: (id) => `ws://test/${id}`,
}));

class FakeSocket {
    static last = null;
    constructor() { FakeSocket.last = this; }
    close() {}
}

const USER = { id: 1, chat_thread_id: 'T1' };
const STAFF_MSG = { from_client: false, is_read: false };

describe('useBuyerCommsUnread', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal('WebSocket', FakeSocket);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('shows the dot when staff left an unread message', async () => {
        usePathname.mockReturnValue('/dashboard/projects');
        api.getChatMessages.mockResolvedValue([STAFF_MSG]);
        const { result } = renderHook(() => useBuyerCommsUnread(USER));
        await waitFor(() => expect(result.current).toBe(true));
    });

    it('clears the dot on the comms page and keeps it cleared after leaving', async () => {
        usePathname.mockReturnValue('/dashboard/projects');
        api.getChatMessages.mockResolvedValueOnce([STAFF_MSG]).mockResolvedValue([]);
        const { result, rerender } = renderHook(() => useBuyerCommsUnread(USER));
        await waitFor(() => expect(result.current).toBe(true));

        usePathname.mockReturnValue('/dashboard/comms');
        rerender();
        expect(result.current).toBe(false);

        usePathname.mockReturnValue('/dashboard/billing');
        rerender();
        expect(result.current).toBe(false);
    });

    it('shows the dot when a staff message arrives over the socket', async () => {
        usePathname.mockReturnValue('/dashboard/projects');
        api.getChatMessages.mockResolvedValue([]);
        const { result } = renderHook(() => useBuyerCommsUnread(USER));
        await waitFor(() => expect(FakeSocket.last).not.toBeNull());
        act(() => {
            FakeSocket.last.onmessage({ data: JSON.stringify({ type: 'message', message: { from_client: false } }) });
        });
        expect(result.current).toBe(true);
    });
});
