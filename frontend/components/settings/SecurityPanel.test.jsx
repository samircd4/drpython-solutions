import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { describeUserAgent } from '@/lib/schemas/account';
import { renderAdmin } from '@/test/admin-utils';
import SecurityPanel from './SecurityPanel';

vi.mock('@/lib/api', () => ({
    api: {
        changePassword: vi.fn(),
        otpGenerate: vi.fn(),
        otpVerify: vi.fn(),
        otpDisable: vi.fn(),
        getMe: vi.fn(),
        getActiveSessions: vi.fn(),
        revokeSession: vi.fn(),
        revokeAllSessions: vi.fn(),
    },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const user = { id: 1, username: 'ada', otp_enabled: false, has_usable_password: true };
const sessions = [
    { id: 1, user_agent: CHROME, ip_address: '10.0.0.1', created_at: '2026-12-01T10:00:00Z', is_current: true },
    { id: 2, user_agent: IPHONE, ip_address: '10.0.0.2', created_at: '2026-11-30T10:00:00Z', is_current: false },
];
const STRONG = 'Str0ng!pass';

describe('SecurityPanel', { timeout: 15000 }, () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getActiveSessions.mockResolvedValue(sessions);
    });

    it('puts the server’s password errors on the right fields', async () => {
        api.changePassword.mockRejectedValue(
            Object.assign(new Error('Bad request'), { data: { old_password: ['Wrong password.'] } }),
        );
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<SecurityPanel user={user} />);

        await ui.type(screen.getByLabelText('Current password'), 'nope');
        await ui.type(screen.getByLabelText('New password'), STRONG);
        await ui.type(screen.getByLabelText('Confirm new password'), STRONG);
        await ui.click(screen.getByRole('button', { name: 'Change password' }));

        expect(await screen.findByText('Wrong password.')).toBeInTheDocument();
        expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
        expect(api.changePassword).toHaveBeenCalledWith({ old_password: 'nope', new_password: STRONG, confirm_password: STRONG });
    });

    it('lets a guest-checkout account set a password without the current one', async () => {
        api.changePassword.mockResolvedValue({});
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<SecurityPanel user={{ ...user, has_usable_password: false }} />);

        expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
        await ui.type(screen.getByLabelText('New password'), STRONG);
        await ui.type(screen.getByLabelText('Confirm new password'), STRONG);
        await ui.click(screen.getByRole('button', { name: 'Set password' }));

        await waitFor(() => expect(api.changePassword).toHaveBeenCalledWith({ new_password: STRONG, confirm_password: STRONG }));
        expect(await screen.findByRole('button', { name: 'Change password' })).toBeInTheDocument();
    });

    it('checks mismatched passwords before sending', async () => {
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<SecurityPanel user={user} />);
        await ui.type(screen.getByLabelText('Current password'), 'old');
        await ui.type(screen.getByLabelText('New password'), STRONG);
        await ui.type(screen.getByLabelText('Confirm new password'), 'different');
        await ui.click(screen.getByRole('button', { name: 'Change password' }));
        expect(await screen.findByText("Passwords don't match.")).toBeInTheDocument();
        expect(api.changePassword).not.toHaveBeenCalled();
    });

    it('turns 2FA on: shows the key, verifies the code, then reloads the user', async () => {
        api.otpGenerate.mockResolvedValue({ secret: 'JBSWY3DPEHPK3PXP', provisioning_uri: 'otpauth://totp/x' });
        api.otpVerify.mockResolvedValue({});
        api.getMe.mockResolvedValue({ ...user, otp_enabled: true });
        const onUserChange = vi.fn();
        const ui = userEvent.setup({ delay: null });
        const { client } = renderAdmin(<SecurityPanel user={user} onUserChange={onUserChange} />);

        await ui.click(screen.getByRole('button', { name: 'Turn on' }));
        expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();

        await ui.type(screen.getByLabelText('6-digit code'), '12');
        await ui.click(screen.getByRole('button', { name: 'Verify and turn on' }));
        expect(await screen.findByText('Enter the 6-digit code from your authenticator app.')).toBeInTheDocument();
        expect(api.otpVerify).not.toHaveBeenCalled();

        await ui.type(screen.getByLabelText('6-digit code'), '3456');
        await ui.click(screen.getByRole('button', { name: 'Verify and turn on' }));
        await waitFor(() => expect(api.otpVerify).toHaveBeenCalledWith({ otp: '123456' }));
        await waitFor(() => expect(onUserChange).toHaveBeenCalledWith({ ...user, otp_enabled: true }));
        expect(client.getQueryData(queryKeys.me)).toEqual({ ...user, otp_enabled: true });
    });

    it('shows a wrong 2FA code on the field when turning it off', async () => {
        api.otpDisable.mockRejectedValue(Object.assign(new Error('Bad request'), { data: { otp: ['Invalid OTP token'] } }));
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<SecurityPanel user={{ ...user, otp_enabled: true }} />);

        await ui.click(screen.getByRole('button', { name: 'Turn off' }));
        await ui.type(screen.getByLabelText('6-digit code'), '000000');
        await ui.click(screen.getByRole('button', { name: 'Turn off' }));
        expect(await screen.findByText('Invalid OTP token')).toBeInTheDocument();
    });

    it('lists sessions and signs out another device, then refetches', async () => {
        api.revokeSession.mockResolvedValue({});
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<SecurityPanel user={user} />);

        expect(await screen.findByText('Chrome on Windows')).toBeInTheDocument();
        expect(screen.getByText('This device')).toBeInTheDocument();
        await ui.click(screen.getByRole('button', { name: 'Sign out Safari on iOS' }));

        await waitFor(() => expect(api.revokeSession).toHaveBeenCalledWith(2));
        await waitFor(() => expect(api.getActiveSessions).toHaveBeenCalledTimes(2));
    });

    it('asks before signing out every other device', async () => {
        api.revokeAllSessions.mockResolvedValue({});
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<SecurityPanel user={user} />);

        await ui.click(await screen.findByRole('button', { name: 'Sign out everywhere else' }));
        const dialog = await screen.findByRole('alertdialog');
        expect(within(dialog).getByText(/1 other device/)).toBeInTheDocument();
        await ui.click(within(dialog).getByRole('button', { name: 'Sign out' }));
        await waitFor(() => expect(api.revokeAllSessions).toHaveBeenCalled());
    });
});

describe('describeUserAgent', () => {
    it('tells Edge and Chrome apart and spots phones', () => {
        expect(describeUserAgent(`${CHROME} Edg/130.0`)).toMatchObject({ browser: 'Edge', os: 'Windows' });
        expect(describeUserAgent(CHROME)).toMatchObject({ browser: 'Chrome', mobile: false });
        expect(describeUserAgent(IPHONE)).toMatchObject({ browser: 'Safari', os: 'iOS', mobile: true });
        expect(describeUserAgent('')).toMatchObject({ browser: 'Unknown browser' });
    });
});
