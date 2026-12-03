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

    it('puts an avatar beside every message when avatarFor is given', () => {
        const avatarFor = vi.fn((msg) => ({ name: msg.fromMe ? 'Admin Test' : 'Ada Lovelace' }));
        render(<ChatMessageList messages={messages} now={now} avatarFor={avatarFor} />);
        const avatars = screen.getAllByTestId('message-avatar');
        expect(avatars).toHaveLength(messages.length);
        expect(avatars[0]).toHaveTextContent('AL');
        expect(avatars[1]).toHaveTextContent('AT');
    });

    it('has no avatars without avatarFor (the compact public widget)', () => {
        render(<ChatMessageList messages={messages} now={now} />);
        expect(screen.queryByTestId('message-avatar')).not.toBeInTheDocument();
    });

    it('offers Reply on sent messages only, and passes the message to onReply', async () => {
        const user = userEvent.setup();
        const onReply = vi.fn();
        const sending = { id: 'tmp-9', text: 'on its way', fromMe: true, timestamp: now, status: 'sending' };
        render(<ChatMessageList messages={[...messages, sending]} now={now} onReply={onReply} />);
        const buttons = screen.getAllByRole('button', { name: /^Reply to/ });
        expect(buttons).toHaveLength(messages.length);
        await user.click(screen.getByRole('button', { name: /^Reply to .*Morning!/ }));
        expect(onReply).toHaveBeenCalledWith(expect.objectContaining({ id: 2, text: 'Morning!' }));
    });

    it('has no Reply buttons without onReply', () => {
        render(<ChatMessageList messages={messages} now={now} />);
        expect(screen.queryByRole('button', { name: /^Reply to/ })).not.toBeInTheDocument();
    });

    it('shows the quoted message on a reply and jumps to the original', async () => {
        const user = userEvent.setup();
        const reply = {
            id: 5,
            text: 'Got it, thanks',
            fromMe: true,
            timestamp: new Date(2026, 11, 2, 9, 10),
            replyTo: { id: 1, text: 'Hello from yesterday', attachmentName: null, senderName: 'Ada Lovelace' },
        };
        render(<ChatMessageList messages={[...messages, reply]} now={now} />);
        const quote = screen.getByRole('button', { name: /Replying to \(go to message\)/ });
        expect(quote).toHaveTextContent('Ada Lovelace');
        expect(quote).toHaveTextContent('Hello from yesterday');
        const original = document.getElementById('msg-1');
        original.scrollIntoView = vi.fn();
        await user.click(quote);
        expect(original.scrollIntoView).toHaveBeenCalled();
    });

    it('shows a quote without a jump when the original is not loaded', () => {
        const reply = {
            id: 6,
            text: 'About that file',
            fromMe: false,
            timestamp: now,
            replyTo: { id: 999, text: '', attachmentName: 'old.pdf', senderName: 'Admin Test' },
        };
        render(<ChatMessageList messages={[reply]} now={now} />);
        expect(screen.queryByRole('button', { name: /Replying to/ })).not.toBeInTheDocument();
        expect(screen.getByText('📎 old.pdf')).toBeInTheDocument();
    });
});
