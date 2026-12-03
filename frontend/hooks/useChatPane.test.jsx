import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStickToBottom } from '@/hooks/useChatPane';

/** A scroller whose sizes jsdom can't compute: set them by hand. */
function Pane({ dep }) {
    const { ref, onScroll } = useStickToBottom(dep, 'pane');
    return (
        <div
            data-testid="scroller"
            onScroll={onScroll}
            ref={(el) => {
                if (el) {
                    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => el.dataset.sh * 1 });
                    Object.defineProperty(el, 'clientHeight', { configurable: true, value: 500 });
                }
                ref.current = el;
            }}
            data-sh="2000"
        >
            <div />
        </div>
    );
}

describe('useStickToBottom', () => {
    it('follows a new newest message even when the count stays the same', () => {
        // A refetched page of a long thread: one message in at the bottom, one out at the top.
        const { rerender, getByTestId } = render(<Pane dep="m50:50:false" />);
        const el = getByTestId('scroller');
        expect(el.scrollTop).toBe(2000);

        el.dataset.sh = '2080';
        rerender(<Pane dep="m51:50:false" />);
        expect(el.scrollTop).toBe(2080);
    });
});
