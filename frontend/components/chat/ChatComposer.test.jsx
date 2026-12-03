import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ChatComposer from './ChatComposer';

function Harness({ onSend = vi.fn().mockResolvedValue(true), ...props }) {
    const [value, setValue] = useState('');
    return (
        <ChatComposer
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onSend={async (payload) => {
                const ok = await onSend(payload);
                if (ok) setValue('');
                return ok;
            }}
            {...props}
        />
    );
}

const pickFile = (file) =>
    fireEvent.change(screen.getByTestId('chat-file-input'), { target: { files: [file] } });

describe('ChatComposer', () => {
    it('guests get a sign-in link instead of the file picker', () => {
        render(<Harness canAttach={false} />);
        expect(screen.getByRole('link', { name: 'Sign in to send files' })).toHaveAttribute('href', '/admin/login');
        expect(screen.queryByTestId('chat-file-input')).not.toBeInTheDocument();
    });

    it('attach="off" shows neither the picker nor the sign-in link (admin replying to a visitor)', () => {
        render(<Harness attach="off" inputId="admin-chat-input" />);
        expect(screen.queryByRole('link', { name: /sign in/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Attach a file' })).not.toBeInTheDocument();
        expect(screen.getByLabelText('Message')).toHaveAttribute('id', 'admin-chat-input');
    });

    it('Enter sends, Shift+Enter adds a new line', async () => {
        const user = userEvent.setup();
        const onSend = vi.fn().mockResolvedValue(true);
        render(<Harness onSend={onSend} />);
        const box = screen.getByLabelText('Message');
        await user.type(box, 'line one{Shift>}{Enter}{/Shift}line two');
        expect(box).toHaveValue('line one\nline two');
        await user.keyboard('{Enter}');
        expect(onSend).toHaveBeenCalledWith({ text: 'line one\nline two', file: null });
    });

    it('rejects a file of the wrong type', () => {
        render(<Harness canAttach />);
        pickFile(new File(['MZ'], 'run.exe', { type: 'application/octet-stream' }));
        expect(screen.getByRole('alert')).toHaveTextContent("isn't allowed");
        expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    });

    it('rejects a file over 10 MB', () => {
        render(<Harness canAttach />);
        const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
        Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 });
        pickFile(big);
        expect(screen.getByRole('alert')).toHaveTextContent('10 MB');
    });

    it('sends a valid file without text and clears it', async () => {
        const user = userEvent.setup();
        const onSend = vi.fn().mockResolvedValue(true);
        render(<Harness canAttach onSend={onSend} />);
        const pdf = new File(['%PDF-1.4'], 'brief.pdf', { type: 'application/pdf' });
        pickFile(pdf);
        expect(screen.getByText('brief.pdf')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Send message' }));
        expect(onSend).toHaveBeenCalledWith({ text: '', file: pdf });
        expect(screen.queryByText('brief.pdf')).not.toBeInTheDocument();
    });

    it('can remove a picked file', async () => {
        const user = userEvent.setup();
        render(<Harness canAttach />);
        pickFile(new File(['a'], 'notes.txt', { type: 'text/plain' }));
        await user.click(screen.getByRole('button', { name: 'Remove notes.txt' }));
        expect(screen.queryByText('notes.txt')).not.toBeInTheDocument();
    });

    it('shows the reply bar, focuses the box, and cancels with X or Escape', async () => {
        const user = userEvent.setup();
        const onCancelReply = vi.fn();
        const replyTo = { id: 2, name: 'Ada Lovelace', text: 'And today' };
        const { rerender } = render(<Harness replyTo={replyTo} onCancelReply={onCancelReply} />);
        expect(screen.getByText('Replying to Ada Lovelace')).toBeInTheDocument();
        expect(screen.getByText('And today')).toBeInTheDocument();
        expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus();

        await user.keyboard('{Escape}');
        expect(onCancelReply).toHaveBeenCalledTimes(1);
        await user.click(screen.getByRole('button', { name: 'Cancel reply' }));
        expect(onCancelReply).toHaveBeenCalledTimes(2);

        rerender(<Harness replyTo={null} onCancelReply={onCancelReply} />);
        expect(screen.queryByTestId('reply-bar')).not.toBeInTheDocument();
    });
});
