import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import SellerProjectsTab from './SellerProjectsTab';

vi.mock('@/lib/api', () => ({ api: { getSellerStats: vi.fn() } }));

const state = { data: {} };
vi.mock('@/hooks/useDashboard', () => ({ useDashboardData: () => state.data }));

const PROJECTS = [
    { id: 'PRJ-1', title: 'Price scraper', client_name: 'Acme', stage: 'Dev', status: 'active', progress: 40, deadline: '2026-12-31', milestones: [{ done: true }, { done: false }] },
    { id: 'PRJ-2', title: 'Old ETL', client_name: 'Globex', stage: 'Complete', status: 'completed', progress: 100, deadline: null, milestones: [] },
];

function setup(overrides = {}) {
    state.data = { projects: PROJECTS, projectsLoading: false, projectsError: null, refetchProjects: vi.fn(), ...overrides };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={qc}>
            <SellerProjectsTab />
        </QueryClientProvider>,
    );
}

describe('SellerProjectsTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getSellerStats.mockResolvedValue({ total_earnings: 1250.5, pending_payouts: 300, active_projects_count: 1, completed_projects_count: 1 });
    });

    it('shows earnings from the stats endpoint and links each project to its page', async () => {
        setup();
        expect(await screen.findByText('$1,250.50')).toBeInTheDocument();
        expect(screen.getByText('$300.00')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Price scraper' })).toHaveAttribute('href', '/dashboard/projects/PRJ-1');
        expect(screen.getByRole('link', { name: 'Open Old ETL' })).toHaveAttribute('href', '/dashboard/projects/PRJ-2');
    });

    it('filters by the backend status values', async () => {
        setup();
        await userEvent.click(screen.getByRole('combobox', { name: 'Statuses' }));
        await userEvent.click(await screen.findByRole('option', { name: 'Completed' }));
        await waitFor(() => expect(screen.queryByText('Price scraper')).not.toBeInTheDocument());
        expect(screen.getByText('Old ETL')).toBeInTheDocument();
    });

    it('shows an empty state with no projects and an error state with a retry', async () => {
        const { unmount } = setup({ projects: [] });
        expect(screen.getByText('No projects assigned yet')).toBeInTheDocument();
        unmount();
        const refetchProjects = vi.fn();
        setup({ projects: [], projectsError: new Error('boom'), refetchProjects });
        await userEvent.click(screen.getByRole('button', { name: /try again|retry/i }));
        expect(refetchProjects).toHaveBeenCalled();
    });
});
