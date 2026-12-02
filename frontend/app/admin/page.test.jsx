import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import AdminDashboardPage from './page';
import { monthOverMonth } from '@/components/admin/ClientAcquisitionChart';
import { activityKind } from '@/hooks/useAdminStats';

vi.mock('@/lib/api', () => ({
    api: { getAdminStats: vi.fn(), getAdminActivity: vi.fn() },
    getFullAvatarUrl: (u) => u,
}));
// The world map loads its geography from a CDN; not needed here.
vi.mock('react-simple-maps', () => ({
    ComposableMap: ({ children }) => <svg>{children}</svg>,
    ZoomableGroup: ({ children }) => <g>{children}</g>,
    Geographies: () => null,
    Geography: () => null,
    Marker: ({ children }) => <g>{children}</g>,
}));

const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stats = (over = {}) => ({
    mrr: 300,
    active_projects: 4,
    total_leads: 9,
    new_leads: 1,
    total_clients: 13,
    revenue_overview: months.map((name, i) => ({ name, revenue: i === 5 ? 300 : 0 })),
    project_status: [
        { name: 'Completed', count: 1 },
        { name: 'In Progress', count: 3 },
        { name: 'Pending', count: 0 },
        { name: 'Cancelled', count: 1 },
    ],
    client_acquisition: months.map((name, i) => ({ name, clients: i })),
    map_data: [],
    ...over,
});

function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <AdminDashboardPage />
        </QueryClientProvider>,
    );
}

describe('admin dashboard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getAdminActivity.mockResolvedValue([
            { id: 1, action_text: "Project 'X' created.", timestamp: '2026-12-01T10:00:00Z' },
        ]);
    });

    it('shows a loading skeleton, then the stat cards and activity', async () => {
        const client = (id) => ({ id, name: `C${id}`, email: '', avatar: '', country: 'Spain', coordinates: [0, 0], projectsCount: 1, investedAmount: 0 });
        api.getAdminStats.mockResolvedValue(stats({ map_data: [client('1'), client('2')] }));
        renderPage();
        expect(screen.getByLabelText('Loading dashboard')).toBeInTheDocument();
        expect(await screen.findByText('$300')).toBeInTheDocument();
        expect(screen.getByText('1 new')).toBeInTheDocument();
        expect(screen.getByText('13')).toBeInTheDocument();
        expect(await screen.findByText("Project 'X' created.")).toBeInTheDocument();
        // The map summarises the real map_data, not the old 12 fake clients.
        expect(screen.getByText('2 clients in 1 country. Scroll to zoom, drag to pan.')).toBeInTheDocument();
    });

    it('shows empty states instead of fake data', async () => {
        api.getAdminStats.mockResolvedValue(
            stats({
                revenue_overview: months.map((name) => ({ name, revenue: 0 })),
                project_status: [{ name: 'Completed', count: 0 }],
                client_acquisition: months.map((name) => ({ name, clients: 0 })),
                map_data: [],
            }),
        );
        api.getAdminActivity.mockResolvedValue([]);
        renderPage();
        expect(await screen.findByText('No paid invoices yet')).toBeInTheDocument();
        expect(screen.getByText('No projects yet')).toBeInTheDocument();
        expect(screen.getByText('No new clients in this period')).toBeInTheDocument();
        expect(screen.getByText(/No clients yet/)).toBeInTheDocument();
        expect(await screen.findByText('No activity yet')).toBeInTheDocument();
    });

    it('shows an error with a working Retry', async () => {
        api.getAdminStats.mockRejectedValueOnce(new Error('Server down')).mockResolvedValueOnce(stats());
        renderPage();
        expect(await screen.findByText('Server down')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /retry/i }));
        await waitFor(() => expect(screen.getByText('$300')).toBeInTheDocument());
    });
});

describe('dashboard helpers', () => {
    it('monthOverMonth compares the last two months', () => {
        expect(monthOverMonth([{ clients: 2 }, { clients: 3 }])).toBe(50);
        expect(monthOverMonth([{ clients: 0 }, { clients: 3 }])).toBeNull();
        expect(monthOverMonth([{ clients: 3 }])).toBeNull();
    });

    it('activityKind classifies activity text', () => {
        expect(activityKind('Project created')).toBe('new');
        expect(activityKind('Quote sent')).toBe('pending');
        expect(activityKind('Invoice paid')).toBe('done');
    });
});
