import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { getStoredActiveRole, setStoredActiveRole, useStoredActiveRole } from '@/lib/active-role';
import { renderAdmin } from '@/test/admin-utils';
import UserAvatarDropdown from './UserAvatarDropdown';

vi.mock('@/lib/api', () => ({
    api: { switchRole: vi.fn(), becomeSeller: vi.fn(), becomeBuyer: vi.fn() },
    getFullAvatarUrl: (url) => url,
}));

const reload = vi.fn();
const BOTH = { username: 'sam', is_both: true, is_buyer: true, is_seller: true, active_role: 'buyer' };

function renderMenu(user, props = {}) {
    return renderAdmin(
        <UserAvatarDropdown currentUser={user} userDisplayName="Sam Doe" userInitials="SD" handleLogout={vi.fn()} {...props} />,
    );
}

describe('UserAvatarDropdown', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } });
    });

    it('lists the account links and signs out', async () => {
        const handleLogout = vi.fn();
        renderMenu(BOTH, { handleLogout });
        await userEvent.click(screen.getByRole('button', { name: 'Account menu for Sam Doe' }));
        expect(screen.getByText('Buyer + seller · buyer mode')).toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: /Buyer dashboard/ })).toHaveAttribute('href', '/dashboard');
        expect(screen.getByRole('menuitem', { name: /Settings/ })).toHaveAttribute('href', '/dashboard/settings');
        await userEvent.click(screen.getByRole('menuitem', { name: /Sign out/ }));
        expect(handleLogout).toHaveBeenCalled();
    });

    it('switches mode, remembers it and reloads', async () => {
        api.switchRole.mockResolvedValue({ user: { ...BOTH, active_role: 'seller' } });
        renderMenu(BOTH);
        await userEvent.click(screen.getByRole('button', { name: 'Account menu for Sam Doe' }));
        await userEvent.click(screen.getByRole('menuitem', { name: /Switch to seller mode/ }));
        expect(api.switchRole).toHaveBeenCalledWith('seller');
        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(getStoredActiveRole()).toBe('seller');
    });

    it('keeps the menu open with an error when the switch fails', async () => {
        api.switchRole.mockRejectedValue(new Error('Server said no'));
        renderMenu(BOTH);
        await userEvent.click(screen.getByRole('button', { name: 'Account menu for Sam Doe' }));
        await userEvent.click(screen.getByRole('menuitem', { name: /Switch to seller mode/ }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Server said no');
        expect(reload).not.toHaveBeenCalled();
    });

    it('offers "Become a seller" to a buyer-only account', async () => {
        api.becomeSeller.mockResolvedValue({});
        renderMenu({ username: 'b', is_buyer: true, is_seller: false, active_role: 'buyer' });
        await userEvent.click(screen.getByRole('button', { name: 'Account menu for Sam Doe' }));
        expect(screen.queryByRole('menuitem', { name: /Switch to/ })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('menuitem', { name: /Become a seller/ }));
        expect(api.becomeSeller).toHaveBeenCalled();
    });

    it('shows admin links and no role actions for staff', async () => {
        renderMenu({ username: 'admin', is_staff: true });
        await userEvent.click(screen.getByRole('button', { name: 'Account menu for Sam Doe' }));
        expect(screen.getByRole('menuitem', { name: /Admin dashboard/ })).toHaveAttribute('href', '/admin');
        expect(screen.getByRole('menuitem', { name: /Settings/ })).toHaveAttribute('href', '/admin/settings');
        expect(screen.queryByRole('menuitem', { name: /Become|Switch/ })).not.toBeInTheDocument();
    });
});

describe('useStoredActiveRole', () => {
    beforeEach(() => localStorage.clear());

    it('defaults to buyer and follows writes', () => {
        const { result } = renderHook(() => useStoredActiveRole());
        expect(result.current).toBe('buyer');
        act(() => setStoredActiveRole('seller'));
        expect(result.current).toBe('seller');
    });
});
