import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ContactForm from './ContactForm';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { getMe: vi.fn(), createLead: vi.fn() } }));

function renderForm() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <ContactForm />
        </QueryClientProvider>,
    );
}

async function fill(user) {
    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Message'), 'Can you scrape three supplier sites weekly?');
    await user.click(screen.getByRole('button', { name: /send message/i }));
}

describe('ContactForm', () => {
    beforeEach(() => vi.clearAllMocks());

    it('shows validation messages and does not submit', async () => {
        const user = userEvent.setup();
        renderForm();
        await user.click(screen.getByRole('button', { name: /send message/i }));
        expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
        expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
        expect(api.createLead).not.toHaveBeenCalled();
    });

    it('sends a lead and shows the confirmation', async () => {
        api.createLead.mockResolvedValue({ id: 'LDR-0001' });
        const user = userEvent.setup();
        renderForm();
        await fill(user);
        await waitFor(() =>
            expect(api.createLead).toHaveBeenCalledWith({
                client_name: 'Ada Lovelace',
                client_email: 'ada@example.com',
                title: 'Website contact form: Ada Lovelace',
                description: 'Can you scrape three supplier sites weekly?',
            }),
        );
        expect(await screen.findByRole('heading', { name: 'Message sent' })).toBeInTheDocument();
    });

    it('maps a DRF 400 onto the matching field', async () => {
        api.createLead.mockRejectedValue(
            Object.assign(new Error('Bad request'), { status: 400, data: { client_email: ['Enter a valid email address.'] } }),
        );
        const user = userEvent.setup();
        renderForm();
        await fill(user);
        expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
        expect(screen.queryByText(/wasn.t sent/)).not.toBeInTheDocument();
    });
});
