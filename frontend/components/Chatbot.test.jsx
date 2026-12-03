import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { renderAdmin } from '@/test/admin-utils';
import { detectCountry } from '@/lib/geo';
import Chatbot from './Chatbot';

let pathname = '/services';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/lib/api', () => ({
    api: { getChatMessages: vi.fn(), sendChatMessageWithAttachment: vi.fn() },
    isAuthenticated: () => false,
    getWebSocketUrl: (id) => `ws://test/ws/chat/${id}/`,
    getGuestWebSocketUrl: (id) => `ws://test/ws/guest/?session_id=${id}`,
}));
vi.mock('@/lib/geo', () => ({ detectCountry: vi.fn() }));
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
        act(() => {
            this.readyState = 1;
            this.onopen?.();
        });
    }
}
Element.prototype.scrollTo ??= () => {};

const identifies = (ws) => ws.sent.filter((f) => f.type === 'identify');

describe('Chatbot (visitor)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        FakeSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeSocket);
        localStorage.clear();
        sessionStorage.clear();
        pathname = '/services';
        detectCountry.mockResolvedValue('Bangladesh');
    });
    afterEach(() => vi.unstubAllGlobals());

    it('tells staff the full page URL and the browser time zone, without a country lookup', async () => {
        renderAdmin(<Chatbot />);
        await waitFor(() => expect(FakeSocket.instances).toHaveLength(1));
        const ws = FakeSocket.instances[0];
        ws.open();
        const [first] = identifies(ws);
        expect(first.page).toBe(window.location.href);
        expect(first.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
        expect(first).not.toHaveProperty('country');
        // Merely browsing never looks the visitor up by IP.
        expect(detectCountry).not.toHaveBeenCalled();
    });

    it('sends the new page when the visitor navigates', async () => {
        const { client, rerender } = renderAdmin(<Chatbot />);
        await waitFor(() => expect(FakeSocket.instances).toHaveLength(1));
        const ws = FakeSocket.instances[0];
        ws.open();
        const before = identifies(ws).length;
        pathname = '/pricing';
        rerender(
            <QueryClientProvider client={client}>
                <TooltipProvider>
                    <Chatbot />
                </TooltipProvider>
            </QueryClientProvider>,
        );
        await waitFor(() => expect(identifies(ws).length).toBe(before + 1));
    });

    it('looks up the country once the chat is opened, once per browser session', async () => {
        renderAdmin(<Chatbot />);
        await waitFor(() => expect(FakeSocket.instances).toHaveLength(1));
        const ws = FakeSocket.instances[0];
        ws.open();
        await userEvent.click(screen.getByRole('button', { name: /open chat/i }));
        await waitFor(() => expect(identifies(ws)).toContainEqual({ type: 'identify', country: 'Bangladesh' }));
        expect(detectCountry).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem('chat_visitor_country')).toBe('Bangladesh');
    });
});
