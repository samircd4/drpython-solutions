import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { SEEN_KEYS, useAdminUnread } from './useAdminUnread';

let pathname = '/admin';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/lib/api', () => ({
    api: {
        getAdminLeads: vi.fn(),
        getAdminReviews: vi.fn(),
        getAdminClients: vi.fn(),
        getGuestSessions: vi.fn(),
        getAdminDirectConversations: vi.fn(),
    },
    getGuestWatchWebSocketUrl: () => 'ws://test/ws/guest-watch/',
}));

class FakeSocket {
    static instances = [];
    constructor(url) {
        this.url = url;
        this.close = vi.fn();
        FakeSocket.instances.push(this);
    }
}

function wrapper({ children }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useAdminUnread', () => {
    beforeEach(() => {
        pathname = '/admin';
        localStorage.clear();
        FakeSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeSocket);
        api.getAdminLeads.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
        api.getAdminReviews.mockResolvedValue({ results: [{ id: 1 }] });
        api.getAdminClients.mockResolvedValue([{ unread_count: 2 }, { unread_count: 0 }]);
        api.getGuestSessions.mockResolvedValue([{ unread_count: 1 }]);
        // One client↔seller conversation waiting for support, one already joined.
        api.getAdminDirectConversations.mockResolvedValue([
            { id: 40, support: { status: 'pending' } },
            { id: 41, support: { status: 'joined' } },
        ]);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('counts leads and reviews not yet seen, plus unread messages and pending support requests', async () => {
        localStorage.setItem(SEEN_KEYS.leads, '1');
        const { result } = renderHook(() => useAdminUnread(), { wrapper });
        await waitFor(() => expect(result.current.total).toBe(2 + 1 + 4));
        expect(result.current).toMatchObject({ leads: 2, reviews: 1, messages: 4 });
    });

    it('marks leads as seen while on the leads page', async () => {
        pathname = '/admin/leads';
        const { result } = renderHook(() => useAdminUnread(), { wrapper });
        await waitFor(() => expect(localStorage.getItem(SEEN_KEYS.leads)).toBe('3'));
        expect(result.current.leads).toBe(0);
    });

    it('hides message count on the messages page', async () => {
        pathname = '/admin/communications';
        const { result } = renderHook(() => useAdminUnread(), { wrapper });
        await waitFor(() => expect(result.current.reviews).toBe(1));
        expect(result.current.messages).toBe(0);
    });

    it('opens the guest-watch socket only with a token, and makes no requests when disabled', async () => {
        renderHook(() => useAdminUnread({ enabled: false }), { wrapper });
        expect(api.getAdminLeads).not.toHaveBeenCalled();
        expect(FakeSocket.instances).toHaveLength(0);

        localStorage.setItem('access_token', 'abc');
        const { unmount } = renderHook(() => useAdminUnread(), { wrapper });
        expect(FakeSocket.instances[0].url).toBe('ws://test/ws/guest-watch/?token=abc');
        unmount();
        expect(FakeSocket.instances[0].close).toHaveBeenCalled();
    });
});
