import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ChatMessageList from './ChatMessageList';

const now = new Date(2026, 11, 2, 14, 32);

const messages = [
    { id: 1, text: 'Hello from yesterday', fromMe: false, timestamp: new Date(2026, 11, 1, 9, 5) },
    { id: 2, text: 'Morning!', fromMe: true, is_read: true, timestamp: new Date(2026, 11, 2, 8, 30) },
    {
        id: 3,
        text: '',
        fromMe: true,
        is_read: false,
        timestamp: new Date(2026, 11, 2, 8, 31),
        attachment: '/media/chat_attachments/brief.pdf',
        attachment_name: 'brief.pdf',
        attachment_size: 2048,
    },
    {
        id: 4,
        text: 'Screenshot',
        fromMe: false,
        timestamp: new Date(2026, 11, 2, 9, 0),
        attachment: '/media/chat_attachments/shot.png',
        attachment_name: 'shot.png',
    },
];

describe('ChatMessageList', () => {
    it('shows a separator for each day', () => {
        render(<ChatMessageList messages={messages} now={now} />);
        expect(screen.getByText('Yesterday')).toBeInTheDocument();
        expect(screen.getByText('Today')).toBeInTheDocument();
    });

    it('shows the time on each message with the full date and time', () => {
        render(<ChatMessageList messages={messages} now={now} />);
        const time = screen.getByTitle('Wed 2 Dec 2026, 08:30');
        expect(time.tagName).toBe('TIME');
        expect(time).toHaveAttribute('dateTime', messages[1].timestamp.toISOString());
        expect(time).toHaveTextContent('08:30');
        expect(screen.getByTitle('Tue 1 Dec 2026, 09:05')).toBeInTheDocument();
    });

    it('shows read ticks for my messages', () => {
        render(<ChatMessageList messages={messages} now={now} />);
        expect(screen.getByText('Read')).toBeInTheDocument();
        expect(screen.getByText('Sent')).toBeInTheDocument();
    });

    it('renders a file chip and an image preview', () => {
        render(<ChatMessageList messages={messages} now={now} />);
        const file = screen.getByRole('link', { name: /brief\.pdf/ });
        expect(file).toHaveAttribute('href', expect.stringContaining('/media/chat_attachments/brief.pdf'));
        expect(within(file).getByText('2.0 KB')).toBeInTheDocument();
        const img = screen.getByRole('img', { name: 'shot.png' });
        expect(img).toHaveAttribute('src', expect.stringContaining('/media/chat_attachments/shot.png'));
    });

    it('shows a failed upload with retry', async () => {
        const user = userEvent.setup();
        const onRetry = vi.fn();
        const failed = {
            id: 'tmp-1',
            text: 'see file',
            fromMe: true,
            timestamp: now,
            attachment_name: 'big.zip',
            status: 'failed',
            error: 'File is larger than 10 MB.',
        };
        render(<ChatMessageList messages={[failed]} now={now} onRetry={onRetry} />);
        expect(screen.getByRole('alert')).toHaveTextContent('File is larger than 10 MB.');
        await user.click(screen.getByRole('button', { name: /retry/i }));
        expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ id: 'tmp-1' }));
    });

    it('shows the typing indicator', () => {
        render(<ChatMessageList messages={[]} isTyping now={now} />);
        expect(screen.getByLabelText('Support is typing')).toBeInTheDocument();
    });
});
