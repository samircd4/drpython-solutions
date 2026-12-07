import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { renderAdmin } from '@/test/admin-utils';
import NotificationsMenu from './NotificationsMenu';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/api', () => ({
    api: {
        getNotifications: vi.fn(),
        getUnreadNotificationCount: vi.fn(),
        markNotificationRead: vi.fn(),
        markAllNotificationsRead: vi.fn(),
    },
}));

const NOTICES = {
    count: 2,
    results: [
        { id: 1, kind: 'invoice_sent', title: 'New invoice INV-0001', body: 'USD 19.99 for Shop.', link: '/dashboard/billing', is_read: false, created_at: new Date().toISOString() },
        { id: 2, kind: 'project_status', title: 'Shop moved to Dev', body: '', link: '/dashboard/projects/PRJ-001', is_read: true, created_at: new Date().toISOString() },
    ],
};

describe('NotificationsMenu', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getUnreadNotificationCount.mockResolvedValue({ unread: 1 });
        api.getNotifications.mockResolvedValue(NOTICES);
        api.markNotificationRead.mockResolvedValue({ ...NOTICES.results[0], is_read: true });
        api.markAllNotificationsRead.mockResolvedValue({ marked: 1 });
    });

    it('shows the unread count and loads the list only when opened', async () => {
        renderAdmin(<NotificationsMenu role="buyer" />);
        const bell = await screen.findByRole('button', { name: 'Notifications, 1 unread' });
        expect(api.getUnreadNotificationCount).toHaveBeenCalledWith('client');
        expect(api.getNotifications).not.toHaveBeenCalled();
        await userEvent.click(bell);
        expect(await screen.findByText('New invoice INV-0001')).toBeInTheDocument();
        expect(api.getNotifications).toHaveBeenCalledWith('client');
    });

    it('marks a notice read and follows its link', async () => {
        renderAdmin(<NotificationsMenu role="buyer" />);
        await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
        await userEvent.click(await screen.findByText('New invoice INV-0001'));
        expect(api.markNotificationRead).toHaveBeenCalledWith('client', 1);
        expect(push).toHaveBeenCalledWith('/dashboard/billing');
    });

    it('does not re-mark a notice that is already read', async () => {
        renderAdmin(<NotificationsMenu role="buyer" />);
        await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
        await userEvent.click(await screen.findByText('Shop moved to Dev'));
        expect(api.markNotificationRead).not.toHaveBeenCalled();
        expect(push).toHaveBeenCalledWith('/dashboard/projects/PRJ-001');
    });

    it('marks everything read', async () => {
        renderAdmin(<NotificationsMenu role="seller" />);
        await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
        await userEvent.click(await screen.findByRole('button', { name: /mark all read/i }));
        expect(api.markAllNotificationsRead).toHaveBeenCalledWith('seller');
        await waitFor(() => expect(screen.getByRole('button', { name: /mark all read/i })).toBeDisabled());
    });

    it('shows the empty state', async () => {
        api.getUnreadNotificationCount.mockResolvedValue({ unread: 0 });
        api.getNotifications.mockResolvedValue({ count: 0, results: [] });
        renderAdmin(<NotificationsMenu role="buyer" />);
        await userEvent.click(await screen.findByRole('button', { name: 'Notifications' }));
        expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
    });
});
