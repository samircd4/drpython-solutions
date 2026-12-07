import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderAdmin } from '@/test/admin-utils';
import { viewerOf } from '@/hooks/useProjectDetail';
import ProjectDetailSidebar from './ProjectDetailSidebar';

vi.mock('@/lib/api', () => ({ api: { getAdminServices: vi.fn(() => Promise.resolve([])) }, getFullAvatarUrl: (u) => u }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const project = {
    id: 'PRJ-1',
    title: 'Scraper',
    status: 'active',
    stage: 'Dev',
    priority: 'High',
    value: '1000.00',
    deadline: '2099-01-01',
    milestones: [],
    files: [],
    invoices: [{ id: 1, number: 'INV-1', status: 'paid', amount_total_cents: 25000 }],
    proposals: [],
    client: { name: 'Ada Client', timezone: 'Europe/London' },
    seller_profile: { name: 'Sam Seller' },
};

const renderAs = (viewer, overrides = {}) =>
    renderAdmin(<ProjectDetailSidebar project={{ ...project, ...overrides }} viewer={viewer} locked={false} />);

describe('viewerOf', () => {
    it('picks staff, the assigned seller or the buyer', () => {
        expect(viewerOf({ currentUser: { is_staff: true }, activeRole: 'seller', project })).toBe('staff');
        expect(viewerOf({ currentUser: {}, activeRole: 'seller', project })).toBe('seller');
        expect(viewerOf({ currentUser: {}, activeRole: 'seller', project: { ...project, _buyerView: true } })).toBe('client');
        expect(viewerOf({ currentUser: {}, activeRole: 'buyer', project })).toBe('client');
    });
});

describe('ProjectDetailSidebar', () => {
    it('gives the buyer cancel and messages, but no delivery, upload or portfolio controls', () => {
        renderAs('client');
        expect(screen.getByRole('button', { name: 'Cancel project' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /deliver|mark complete/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Choose files' })).not.toBeInTheDocument();
        expect(screen.queryByText('Portfolio image')).not.toBeInTheDocument();
        expect(screen.getByText('Your developer')).toBeInTheDocument();
        expect(screen.getByText('$250.00')).toBeInTheDocument();
    });

    it('lets the assigned seller deliver, upload and send billing', () => {
        renderAs('seller');
        expect(screen.getByRole('button', { name: 'Deliver project' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Choose files' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Invoice' })).toBeInTheDocument();
        expect(screen.getByText('Client')).toBeInTheDocument();
        expect(screen.queryByText('Your developer')).not.toBeInTheDocument();
    });

    it('gives staff complete, the admin link and the service picker', () => {
        renderAs('staff');
        expect(screen.getByRole('button', { name: 'Mark complete' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Edit in admin' })).toHaveAttribute('href', '/admin/projects/PRJ-1');
        expect(screen.getByRole('combobox', { name: 'Service' })).toBeInTheDocument();
        expect(screen.getByText('Assigned seller')).toBeInTheDocument();
    });

    it('hides lifecycle actions once the project is closed', () => {
        renderAs('seller', { status: 'completed', stage: 'Complete' });
        expect(screen.queryByRole('button', { name: 'Deliver project' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Cancel project' })).not.toBeInTheDocument();
    });
});
