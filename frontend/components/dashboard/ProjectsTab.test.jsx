import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProjectsTab from './ProjectsTab';

const state = { data: {} };
vi.mock('@/hooks/useDashboard', () => ({ useDashboardData: () => state.data }));
vi.mock('@/hooks/useDashboardProjects', () => ({ projectStats: () => ({ totalInvestment: 1500, deliverablesCount: 2 }) }));

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const PROJECTS = [
    { id: 'PRJ-1', title: 'Price scraper', seller_name: 'Sam Seller', status: 'active', value: '1000.00', paid_amount: '400.00', progress: 40, deadline: '2026-12-31' },
    { id: 'PRJ-2', title: 'Old ETL', assigned_to_name: 'Dana Detail', status: 'completed', value: '500.00', paid_amount: '500.00', progress: 100, deadline: null },
    { id: 'PRJ-3', title: 'New idea', seller_name: '', status: 'needs_approval', value: '0.00', paid_amount: '0.00', progress: 0, deadline: null },
];

function setup(overrides = {}) {
    state.data = { projects: PROJECTS, projectsLoading: false, projectsError: null, refetchProjects: vi.fn(), ...overrides };
    return render(<ProjectsTab />);
}

describe('ProjectsTab (client)', () => {
    beforeEach(() => vi.clearAllMocks());

    it('lists projects with seller, payment status and paid/total', () => {
        setup();
        expect(screen.getByRole('link', { name: 'Price scraper' })).toHaveAttribute('href', '/dashboard/projects/PRJ-1');
        expect(screen.getAllByText('Sam Seller').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Partial').length).toBeGreaterThan(0);
        expect(screen.getAllByText('$400/$1,000').length).toBeGreaterThan(0);
        expect(screen.getByText('$900')).toBeInTheDocument(); // paid so far
        // The dashboard's projects come from the detail serializer: assigned_to_name.
        expect(screen.getAllByText('Dana Detail').length).toBeGreaterThan(0);
    });

    it('filters by payment status; a project without a price has none', async () => {
        setup();
        await userEvent.click(screen.getByRole('combobox', { name: 'Payments' }));
        await userEvent.click(await screen.findByRole('option', { name: 'Paid' }));
        await waitFor(() => expect(screen.queryByText('Price scraper')).not.toBeInTheDocument());
        expect(screen.getByText('Old ETL')).toBeInTheDocument();
        expect(screen.queryByText('New idea')).not.toBeInTheDocument();
    });

    it('opens a project when its row is clicked', async () => {
        setup();
        await userEvent.click(screen.getByText('PRJ-2'));
        expect(push).toHaveBeenCalledWith('/dashboard/projects/PRJ-2');
    });

    it('shows an empty state and an error state with a retry', async () => {
        const { unmount } = setup({ projects: [] });
        expect(screen.getByText('No projects yet')).toBeInTheDocument();
        unmount();
        const refetchProjects = vi.fn();
        setup({ projects: [], projectsError: new Error('boom'), refetchProjects });
        await userEvent.click(screen.getByRole('button', { name: /try again|retry/i }));
        expect(refetchProjects).toHaveBeenCalled();
    });
});
