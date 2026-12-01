import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CommentForm from './CommentForm';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { getMe: vi.fn(), createBlogComment: vi.fn() } }));

function renderForm(props) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <CommentForm slug="my-post" {...props} />
        </QueryClientProvider>,
    );
}

describe('CommentForm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.createBlogComment.mockResolvedValue({ id: 9 });
    });

    it('validates name and content, email optional', async () => {
        const user = userEvent.setup();
        renderForm();
        await user.type(screen.getByLabelText(/email/i), 'not-an-email');
        await user.click(screen.getByRole('button', { name: /post comment/i }));
        expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
        expect(screen.getByText('Write a comment first.')).toBeInTheDocument();
        expect(screen.getByText(/valid email address, or leave it empty/)).toBeInTheDocument();
        expect(api.createBlogComment).not.toHaveBeenCalled();
    });

    it('posts a reply with the parent id and no empty email', async () => {
        const onDone = vi.fn();
        const user = userEvent.setup();
        renderForm({ parentId: 42, onDone });
        await user.type(screen.getByLabelText('Name'), 'Ada');
        await user.type(screen.getByLabelText('Reply'), 'Thanks, this helped.');
        await user.click(screen.getByRole('button', { name: /post reply/i }));
        await waitFor(() =>
            expect(api.createBlogComment).toHaveBeenCalledWith('my-post', {
                author_name: 'Ada',
                author_email: undefined,
                content: 'Thanks, this helped.',
                parent: 42,
            }),
        );
        await waitFor(() => expect(onDone).toHaveBeenCalled());
    });
});
