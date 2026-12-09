import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MessageAttachment, { downloadUrl } from './MessageAttachment';
import { getFullMediaUrl } from '@/lib/api';

const SIGNED = '/chat/files/12/?u=3&exp=1999999999&sig=abc';

describe('MessageAttachment', () => {
    it('resolves signed chat links against the API host', () => {
        const full = getFullMediaUrl(SIGNED);
        expect(full.endsWith(SIGNED)).toBe(true);
        expect(full).toMatch(/^https?:\/\//);
    });

    it('plays a video inline with a download button', () => {
        render(<MessageAttachment url={SIGNED} name="demo.mp4" size={30 * 1024 * 1024} />);
        const video = screen.getByTestId('chat-video');
        expect(video.tagName).toBe('VIDEO');
        expect(video).toHaveAttribute('controls');
        expect(video).toHaveAttribute('preload', 'metadata');
        expect(video.getAttribute('src')).toContain(SIGNED);
        expect(screen.getByText('30 MB')).toBeInTheDocument();
        const download = screen.getByRole('link', { name: 'Download demo.mp4' });
        expect(download.getAttribute('href')).toContain('&download=1');
    });

    it('opens an image in a lightbox with a download button', async () => {
        render(<MessageAttachment url={SIGNED} name="shot.png" />);
        expect(screen.queryByTestId('image-lightbox')).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'View shot.png full size' }));
        const dialog = await screen.findByTestId('image-lightbox');
        expect(dialog).toHaveTextContent('shot.png');
        expect(screen.getByRole('link', { name: /Download/ }).getAttribute('href')).toContain('download=1');
    });

    it('shows a file chip for other files', () => {
        render(<MessageAttachment url={SIGNED} name="brief.pdf" size={2048} />);
        const link = screen.getByRole('link', { name: /brief\.pdf/ });
        expect(link.getAttribute('href')).toContain('download=1');
        expect(screen.queryByTestId('chat-video')).not.toBeInTheDocument();
    });

    it('falls back to the file chip when the media fails to load (an expired link)', () => {
        render(<MessageAttachment url={SIGNED} name="demo.webm" />);
        fireEvent.error(screen.getByTestId('chat-video'));
        expect(screen.queryByTestId('chat-video')).not.toBeInTheDocument();
        expect(screen.getByText(/Reopen the chat to refresh the link/)).toBeInTheDocument();
    });

    it('builds download links with or without a query string', () => {
        expect(downloadUrl('https://api.x/chat/files/1/?u=1')).toBe('https://api.x/chat/files/1/?u=1&download=1');
        expect(downloadUrl('https://api.x/f')).toBe('https://api.x/f?download=1');
        expect(downloadUrl('')).toBe('');
    });

    it('renders nothing without a url', () => {
        const { container } = render(<MessageAttachment url={null} name="x.png" />);
        expect(container).toBeEmptyDOMElement();
    });
});
