import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSocketDown, reconnectDelay, useReconnectingSocket } from '@/hooks/useReconnectingSocket';

class FakeSocket {
    static CONNECTING = 0;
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
    drop(code = 1006) {
        this.readyState = 3;
        act(() => this.onclose?.({ code }));
    }
}

const last = () => FakeSocket.instances.at(-1);
/** Let the awaited getUrl() resolve. */
const flush = () => act(async () => {});
const advance = (ms) => act(async () => vi.advanceTimersByTimeAsync(ms));

function setup(overrides = {}) {
    let token = 0;
    const props = {
        connectionKey: 'k',
        enabled: true,
        getUrl: vi.fn(async () => `ws://test/?token=t${++token}`),
        onOpen: vi.fn(),
        onMessage: vi.fn(),
        onReconnect: vi.fn(),
        ...overrides,
    };
    const hook = renderHook((p) => useReconnectingSocket(p), { initialProps: props });
    return { ...hook, props };
}

describe('useReconnectingSocket', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        FakeSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeSocket);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('backs off 2 s, 4 s, 8 s, 16 s, then every 30 s', () => {
        expect([0, 1, 2, 3, 4, 9].map(reconnectDelay)).toEqual([2000, 4000, 8000, 16000, 30000, 30000]);
    });

    it('is idle until enabled', async () => {
        const { result } = setup({ enabled: false });
        await flush();
        expect(result.current.status).toBe('idle');
        expect(FakeSocket.instances).toHaveLength(0);
    });

    it('connects, hands frames to onMessage and sends only while open', async () => {
        const { result, props } = setup();
        await flush();
        expect(result.current.status).toBe('connecting');
        expect(result.current.send({ a: 1 })).toBe(false);

        last().open();
        expect(result.current.status).toBe('open');
        expect(props.onOpen).toHaveBeenCalledTimes(1);
        expect(props.onReconnect).not.toHaveBeenCalled();

        act(() => last().onmessage({ data: '{"type":"x"}' }));
        act(() => last().onmessage({ data: 'not json' }));
        expect(props.onMessage).toHaveBeenCalledTimes(1);
        expect(props.onMessage.mock.calls[0][0]).toEqual({ type: 'x' });

        expect(result.current.send({ a: 1 })).toBe(true);
        expect(last().sent).toEqual([{ a: 1 }]);
    });

    it('reconnects with a fresh URL after a drop and reports the reconnect', async () => {
        const { result, props } = setup();
        await flush();
        last().open();
        last().drop();
        expect(result.current.status).toBe('reconnecting');

        await advance(1999);
        expect(FakeSocket.instances).toHaveLength(1);
        await advance(1);
        expect(FakeSocket.instances).toHaveLength(2);
        expect(last().url).toBe('ws://test/?token=t2'); // getUrl is asked again: a fresh token

        last().open();
        expect(result.current.status).toBe('open');
        expect(props.onOpen).toHaveBeenCalledTimes(2);
        expect(props.onReconnect).toHaveBeenCalledTimes(1);
    });

    it('waits longer after each failed attempt, and starts over once connected', async () => {
        setup();
        await flush();
        last().drop(); // never opened
        await advance(2000);
        expect(FakeSocket.instances).toHaveLength(2);
        last().drop();
        await advance(3999);
        expect(FakeSocket.instances).toHaveLength(2);
        await advance(1);
        expect(FakeSocket.instances).toHaveLength(3);

        last().open();
        last().drop();
        await advance(2000);
        expect(FakeSocket.instances).toHaveLength(4);
    });

    it('stops on 4003 and 4004: retrying cannot help', async () => {
        for (const code of [4003, 4004]) {
            FakeSocket.instances = [];
            const { result, unmount } = setup();
            await flush();
            last().drop(code);
            expect(result.current.status).toBe('closed');
            await advance(60_000);
            expect(FakeSocket.instances).toHaveLength(1);
            unmount();
        }
    });

    it('stops when there is no URL (signed out or the refresh failed)', async () => {
        const { result } = setup({ getUrl: vi.fn(async () => null) });
        await flush();
        expect(result.current.status).toBe('closed');
        expect(FakeSocket.instances).toHaveLength(0);
    });

    it('retries at once when the browser comes back online', async () => {
        setup();
        await flush();
        last().drop();
        expect(FakeSocket.instances).toHaveLength(1);
        await act(async () => window.dispatchEvent(new Event('online')));
        expect(FakeSocket.instances).toHaveLength(2);
        // The pending timer was cancelled: no third socket when it would have fired.
        await advance(2000);
        expect(FakeSocket.instances).toHaveLength(2);
    });

    it('closes the socket and stops retrying on unmount, and starts over for a new key', async () => {
        const { rerender, unmount, props, result } = setup();
        await flush();
        last().open();
        const first = last();

        rerender({ ...props, connectionKey: 'other' });
        expect(first.close).toHaveBeenCalled();
        expect(result.current.status).toBe('connecting');
        await flush();
        expect(FakeSocket.instances).toHaveLength(2);
        last().open();

        unmount();
        expect(last().close).toHaveBeenCalled();
        await advance(60_000);
        expect(FakeSocket.instances).toHaveLength(2);
    });

    it('marks reconnecting and closed as down', () => {
        expect(['idle', 'connecting', 'open', 'reconnecting', 'closed'].map(isSocketDown)).toEqual([
            false,
            false,
            false,
            true,
            true,
        ]);
    });
});
