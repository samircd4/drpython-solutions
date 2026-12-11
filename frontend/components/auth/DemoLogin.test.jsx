import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAdmin } from '@/test/admin-utils';
import DemoLogin, { demoLoginEnabled } from './DemoLogin';
import { api } from '@/lib/api';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/api', () => ({ api: { demoLogin: vi.fn() } }));

describe('DemoLogin', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });
    afterEach(() => vi.unstubAllEnvs());

    it('accepts true in any case, 1 and yes; anything else is off', () => {
        for (const v of ['true', 'True', 'TRUE', ' true ', '1', 'yes']) expect(demoLoginEnabled(v)).toBe(true);
        for (const v of ['false', 'False', '0', '', undefined, 'no']) expect(demoLoginEnabled(v)).toBe(false);
    });

    it('renders nothing unless NEXT_PUBLIC_ENABLE_DEMO_LOGIN is "true"', () => {
        vi.stubEnv('NEXT_PUBLIC_ENABLE_DEMO_LOGIN', 'false');
        const { container } = renderAdmin(<DemoLogin />);
        expect(container).toBeEmptyDOMElement();
    });

    it.each([
        ['Login as Admin', 'admin', '/admin', null],
        ['Login as Client', 'client', '/dashboard', 'buyer'],
        ['Login as Seller', 'seller', '/dashboard', 'seller'],
    ])('%s signs in and opens the right dashboard', async (label, role, to, activeRole) => {
        vi.stubEnv('NEXT_PUBLIC_ENABLE_DEMO_LOGIN', 'true');
        api.demoLogin.mockResolvedValue({ access: 'a.b.c' });
        const user = userEvent.setup();
        renderAdmin(<DemoLogin />);
        expect(screen.getByText('Quick Demo Access')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: new RegExp(label, 'i') }));
        await waitFor(() => expect(push).toHaveBeenCalledWith(to));
        expect(api.demoLogin).toHaveBeenCalledWith(role);
        expect(localStorage.getItem('active_role')).toBe(activeRole);
    });

    it('shows the server error and lets the visitor try again', async () => {
        vi.stubEnv('NEXT_PUBLIC_ENABLE_DEMO_LOGIN', 'true');
        api.demoLogin.mockRejectedValue(new Error("Demo data isn't loaded yet. Try again in a minute."));
        const user = userEvent.setup();
        renderAdmin(<DemoLogin />);
        await user.click(screen.getByRole('button', { name: /login as client/i }));
        expect(await screen.findByText(/isn't loaded yet/i)).toBeInTheDocument();
        expect(push).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: /login as client/i })).toBeEnabled();
    });
});
