import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ShareModal from './ShareModal';

describe('ShareModal', () => {
    const url = 'https://drpythonsolutions.com/services/price-monitor';

    it('copies the link and confirms', async () => {
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
        render(<ShareModal isOpen onClose={() => {}} title="Price monitoring" url={url} />);

        expect(screen.getByLabelText('Link')).toHaveValue(url);
        await user.click(screen.getByRole('button', { name: 'Copy' }));
        expect(writeText).toHaveBeenCalledWith(url);
        expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });

    it('builds encoded social links that open in a new tab', () => {
        render(<ShareModal isOpen onClose={() => {}} title="Price & stock" url={url} />);
        const x = screen.getByRole('link', { name: /^X/ });
        expect(x).toHaveAttribute('target', '_blank');
        expect(x).toHaveAttribute('rel', 'noopener noreferrer');
        expect(x.getAttribute('href')).toContain(`text=${encodeURIComponent('Price & stock')}`);
        expect(x.getAttribute('href')).toContain(`url=${encodeURIComponent(url)}`);
    });

    it('returns focus to the button that opened it (no DialogTrigger)', async () => {
        const user = userEvent.setup();
        function Harness() {
            const [open, setOpen] = useState(false);
            return (
                <>
                    <button type="button" onClick={() => setOpen(true)}>
                        Open share
                    </button>
                    <ShareModal isOpen={open} onClose={() => setOpen(false)} title="T" url={url} />
                </>
            );
        }
        render(<Harness />);
        const opener = screen.getByRole('button', { name: 'Open share' });
        await user.click(opener);
        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(opener).toHaveFocus();
    });

    it('calls onClose when dismissed', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        render(<ShareModal isOpen onClose={onClose} title="T" url={url} />);
        await user.click(screen.getByRole('button', { name: 'Close' }));
        expect(onClose).toHaveBeenCalled();
    });
});
