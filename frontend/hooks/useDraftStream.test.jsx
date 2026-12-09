import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DRAFT_MAX_CHARS, DRAFT_THROTTLE_MS, useDraftStream } from '@/hooks/useMemberChat';

const { send } = vi.hoisted(() => ({ send: vi.fn(() => true) }));
vi.mock('@/components/chat/UserSocketProvider', () => ({ useUserSocket: () => ({ send }) }));

const drafts = () => send.mock.calls.map(([frame]) => frame);

describe('useDraftStream', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        send.mockClear();
    });
    afterEach(() => vi.useRealTimers());

    it('sends the first keystroke at once, then at most once per throttle window with the latest text', () => {
        const { rerender } = renderHook(({ text }) => useDraftStream(7, text, true), { initialProps: { text: '' } });
        expect(send).not.toHaveBeenCalled(); // nothing typed yet, nothing to clear

        rerender({ text: 'H' });
        rerender({ text: 'He' });
        rerender({ text: 'Hel' });
        expect(drafts()).toEqual([{ type: 'draft', thread_id: 7, text: 'H' }]);

        act(() => vi.advanceTimersByTime(DRAFT_THROTTLE_MS));
        expect(drafts()).toEqual([
            { type: 'draft', thread_id: 7, text: 'H' },
            { type: 'draft', thread_id: 7, text: 'Hel' },
        ]);
    });

    it('clears at once when the box empties (sent or deleted), dropping a pending update', () => {
        const { rerender } = renderHook(({ text }) => useDraftStream(7, text, true), { initialProps: { text: 'a' } });
        rerender({ text: 'ab' }); // throttled, pending
        rerender({ text: '' });
        act(() => vi.advanceTimersByTime(DRAFT_THROTTLE_MS * 2));
        expect(drafts().map((f) => f.text)).toEqual(['a', '']);
    });

    it('clears the draft when leaving the thread', () => {
        const { rerender, unmount } = renderHook(({ id }) => useDraftStream(id, 'hello', true), {
            initialProps: { id: 7 },
        });
        rerender({ id: 8 });
        expect(drafts()).toContainEqual({ type: 'draft', thread_id: 7, text: '' });
        unmount();
        expect(drafts().at(-1)).toEqual({ type: 'draft', thread_id: 8, text: '' });
    });

    it('sends nothing when disabled or without a thread', () => {
        const { rerender } = renderHook(({ id, on }) => useDraftStream(id, 'secret', on), {
            initialProps: { id: 7, on: false },
        });
        rerender({ id: null, on: true });
        act(() => vi.advanceTimersByTime(DRAFT_THROTTLE_MS));
        expect(send).not.toHaveBeenCalled();
    });

    it('cuts long text to the server limit', () => {
        renderHook(() => useDraftStream(7, 'x'.repeat(DRAFT_MAX_CHARS + 50), true));
        expect(drafts()[0].text).toHaveLength(DRAFT_MAX_CHARS);
    });
});
