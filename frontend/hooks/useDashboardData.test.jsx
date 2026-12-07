import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { projectStats, useDashboardProjects, vaultFilesOf } from './useDashboardProjects';
import { pendingBillingCounts, useDashboardBilling, useRespondToProposal } from './useDashboardBilling';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', () => ({
    API_BASE_URL: 'http://test',
    api: {
        getClientProjects: vi.fn(),
        getClientProjectDetail: vi.fn(),
        getSellerProjects: vi.fn(),
        getSellerProjectDetail: vi.fn(),
        getClientProjectInvoices: vi.fn(),
        getClientProjectProposals: vi.fn(),
        respondToProposal: vi.fn(),
        createClientInvoiceCheckout: vi.fn(),
        syncClientInvoiceStripe: vi.fn(),
    },
}));

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return { client, wrapper };
}

const P1 = { id: 'PRJ-1', title: 'Site', value: '100.00', stage: 'Build', files: [{ id: 1, name: 'a.pdf' }] };
const P2 = { id: 'PRJ-2', title: 'App', value: '50.00', stage: 'Complete', files: [] };

describe('useDashboardProjects', () => {
    beforeEach(() => vi.clearAllMocks());

    it('loads the buyer list, then each project detail', async () => {
        api.getClientProjects.mockResolvedValue({ results: [{ id: 'PRJ-1' }, { id: 'PRJ-2' }] });
        api.getClientProjectDetail.mockImplementation((id) => Promise.resolve(id === 'PRJ-1' ? P1 : P2));
        const { wrapper } = setup();
        const { result } = renderHook(() => useDashboardProjects('buyer'), { wrapper });
        await waitFor(() => expect(result.current.projects).toHaveLength(2));
        expect(result.current.projects[0]).toEqual(P1);
        expect(api.getSellerProjects).not.toHaveBeenCalled();
    });

    it('uses the seller endpoints in seller mode and keeps a row whose detail fails', async () => {
        api.getSellerProjects.mockResolvedValue([{ id: 'PRJ-9', title: 'Gig' }]);
        api.getSellerProjectDetail.mockRejectedValue(new Error('boom'));
        const { wrapper } = setup();
        const { result } = renderHook(() => useDashboardProjects('seller'), { wrapper });
        await waitFor(() => expect(result.current.projects).toHaveLength(1));
        expect(result.current.projects[0]).toMatchObject({ id: 'PRJ-9', title: 'Gig', files: [], milestones: [] });
        expect(api.getClientProjects).not.toHaveBeenCalled();
    });

    it('does not fetch until enabled', () => {
        const { wrapper } = setup();
        renderHook(() => useDashboardProjects('buyer', { enabled: false }), { wrapper });
        expect(api.getClientProjects).not.toHaveBeenCalled();
    });

    it('derives vault files and header numbers', () => {
        expect(vaultFilesOf([P1, P2])).toEqual([{ id: 1, name: 'a.pdf', projectName: 'Site', projectId: 'PRJ-1' }]);
        expect(projectStats([P1, P2])).toEqual({ totalInvestment: 150, activeProjectsCount: 1, deliverablesCount: 1 });
    });
});

describe('useDashboardBilling', () => {
    beforeEach(() => vi.clearAllMocks());

    it('merges buyer invoices and proposals across projects, tagged with their project', async () => {
        api.getClientProjectInvoices.mockImplementation((id) => Promise.resolve(id === 'PRJ-1' ? [{ id: 10, status: 'sent' }] : { results: [{ id: 11, status: 'paid' }] }));
        api.getClientProjectProposals.mockImplementation((id) => Promise.resolve(id === 'PRJ-1' ? [{ id: 20, status: 'sent' }] : []));
        const { wrapper } = setup();
        const { result } = renderHook(() => useDashboardBilling('buyer', [P1, P2]), { wrapper });
        await waitFor(() => expect(result.current.invoices).toHaveLength(2));
        expect(result.current.invoices[0]).toMatchObject({ id: 10, _projectId: 'PRJ-1', _projectTitle: 'Site' });
        expect(result.current.proposals).toEqual([expect.objectContaining({ id: 20, _projectId: 'PRJ-1' })]);
        expect(pendingBillingCounts(result.current.invoices, result.current.proposals)).toEqual({ pendingInvoiceCount: 1, pendingProposalCount: 1 });
    });

    it('reads embedded documents in seller mode without a request', () => {
        const sellerProject = { ...P1, invoices: [{ id: 30, status: 'void' }], proposals: [{ id: 31, status: 'draft' }] };
        const { wrapper } = setup();
        const { result } = renderHook(() => useDashboardBilling('seller', [sellerProject]), { wrapper });
        expect(result.current.invoices).toEqual([expect.objectContaining({ id: 30, _projectId: 'PRJ-1' })]);
        expect(api.getClientProjectInvoices).not.toHaveBeenCalled();
        expect(pendingBillingCounts(result.current.invoices, result.current.proposals)).toEqual({ pendingInvoiceCount: 0, pendingProposalCount: 0 });
    });
});

describe('useRespondToProposal', () => {
    it('posts the answer and reloads billing documents', async () => {
        api.respondToProposal.mockResolvedValue({ id: 20, status: 'accepted' });
        const { client, wrapper } = setup();
        const spy = vi.spyOn(client, 'invalidateQueries');
        const { result } = renderHook(() => useRespondToProposal(), { wrapper });
        await act(() => result.current.mutateAsync({ projectId: 'PRJ-1', proposalId: 20, action: 'accept' }));
        expect(api.respondToProposal).toHaveBeenCalledWith('PRJ-1', 20, 'accept');
        expect(spy).toHaveBeenCalledWith({ queryKey: ['client', 'billing'] });
    });
});
