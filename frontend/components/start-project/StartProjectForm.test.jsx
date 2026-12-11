import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import StartProjectForm from './StartProjectForm';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { getMe: vi.fn(), createLead: vi.fn(), createClientProjectRequest: vi.fn() } }));

function renderForm(props = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <StartProjectForm {...props} />
        </QueryClientProvider>,
    );
}

describe('StartProjectForm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.createLead.mockResolvedValue({ id: 'LDR-0001' });
        window.localStorage.clear();
    });

    it('turns a signed-in client\'s brief into a project waiting for approval', async () => {
        window.localStorage.setItem('access_token', 'token');
        api.getMe.mockResolvedValue({ id: 3, username: 'ada', first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com', is_staff: false });
        api.createClientProjectRequest.mockResolvedValue({ id: 'PRJ-0042', status: 'needs_approval' });
        const user = userEvent.setup();
        renderForm({ initialBrief: 'Scrape 300 supplier prices every morning' });

        await user.click(screen.getByRole('radio', { name: /web scraping/i }));
        await user.click(screen.getByRole('button', { name: /continue/i }));
        await user.click(await screen.findByRole('radio', { name: /flexible/i }));
        await user.click(screen.getByRole('button', { name: /continue/i }));
        // Name and email come from the account.
        await waitFor(() => expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com'));
        await user.click(screen.getByRole('button', { name: /continue/i }));
        await user.click(await screen.findByRole('button', { name: /send brief/i }));

        await waitFor(() => expect(api.createClientProjectRequest).toHaveBeenCalledTimes(1));
        expect(api.createClientProjectRequest).toHaveBeenCalledWith({
            kind: 'Web Scraping',
            description: 'Scrape 300 supplier prices every morning',
            budget: '',
            timeline: 'Flexible',
        });
        expect(api.createLead).not.toHaveBeenCalled();
        expect(await screen.findByRole('heading', { name: 'Request sent' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Open the project' })).toHaveAttribute('href', '/dashboard/projects/PRJ-0042');
    });

    it('requires a kind of work before moving on', async () => {
        const user = userEvent.setup();
        renderForm();
        await user.click(screen.getByRole('button', { name: /continue/i }));
        expect(await screen.findByText('Pick the kind of work.')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: /what do you need\?/i })).toBeInTheDocument();
    });

    it('sends the lead with timeline and company kept in the description', async () => {
        const user = userEvent.setup();
        renderForm({ initialBrief: 'Sync our two price spreadsheets every night' });

        await user.click(screen.getByRole('radio', { name: /automation/i }));
        await user.click(screen.getByRole('button', { name: /continue/i }));

        await user.click(await screen.findByRole('radio', { name: /\$1k - \$5k/ }));
        await user.click(screen.getByRole('radio', { name: /asap/i }));
        await user.click(screen.getByRole('button', { name: /continue/i }));

        await user.type(await screen.findByLabelText('Name'), 'Ada Lovelace');
        await user.type(screen.getByLabelText('Email'), 'ada@example.com');
        await user.type(screen.getByLabelText('Company (optional)'), 'Acme');
        // The ?brief= prefill is already in the description.
        expect(screen.getByLabelText(/what do you do by hand/i)).toHaveValue('Sync our two price spreadsheets every night');
        await user.click(screen.getByRole('button', { name: /continue/i }));

        expect(await screen.findByRole('heading', { name: /check and send/i })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /send brief/i }));

        await waitFor(() => expect(api.createLead).toHaveBeenCalledTimes(1));
        expect(api.createLead).toHaveBeenCalledWith({
            client_name: 'Ada Lovelace',
            client_email: 'ada@example.com',
            title: 'Automation Project',
            description: 'Sync our two price spreadsheets every night\n\nTimeline: ASAP\nCompany: Acme',
            estimated_budget: '$1k - $5k',
        });
        expect(await screen.findByRole('heading', { name: /brief received/i })).toBeInTheDocument();
    });

    it('validates the contact step', async () => {
        const user = userEvent.setup();
        renderForm();
        await user.click(screen.getByRole('radio', { name: /web scraping/i }));
        await user.click(screen.getByRole('button', { name: /continue/i }));
        await user.click(await screen.findByRole('button', { name: /continue/i }));
        await user.click(await screen.findByRole('button', { name: /continue/i }));
        expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
        expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
        expect(screen.getByText('Add a sentence or two about what you need.')).toBeInTheDocument();
        expect(api.createLead).not.toHaveBeenCalled();
    });
});
