import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginForm from './LoginForm';
import { api } from '@/lib/api';
import { loginHref, postLoginPath, safeReturnPath } from '@/lib/schemas/auth';

const push = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push }),
    useSearchParams: () => search,
}));
vi.mock('@/lib/api', () => ({ api: { login: vi.fn(), getMe: vi.fn(), googleLogin: vi.fn(), logout: vi.fn() } }));

async function signIn(user) {
    await user.type(await screen.findByLabelText('Email or username'), 'ada');
    await user.type(screen.getByLabelText('Password'), 'secret-pass');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
}

describe('postLoginPath', () => {
    it('sends staff to the admin (or ?from inside it) and others to the dashboard', () => {
        expect(postLoginPath({ is_staff: true }, '/admin/projects')).toBe('/admin/projects');
        expect(postLoginPath({ is_staff: true }, '/services/x')).toBe('/admin');
        expect(postLoginPath({ is_staff: false }, '/admin/projects')).toBe('/dashboard');
    });

    it('sends clients and sellers back to a safe ?from, else the dashboard', () => {
        expect(postLoginPath({ is_staff: false }, '/dashboard/comms?seller=SLR-001')).toBe('/dashboard/comms?seller=SLR-001');
        expect(postLoginPath(null, '/services/42')).toBe('/services/42');
        expect(postLoginPath({ is_staff: false }, '/login?from=/x')).toBe('/dashboard');
        expect(postLoginPath({ is_staff: false }, null)).toBe('/dashboard');
    });

    it('refuses open redirects', () => {
        for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '/\tevil', 'javascript:alert(1)', '', null, 42]) {
            expect(safeReturnPath(bad)).toBeNull();
            expect(postLoginPath({ is_staff: false }, bad)).toBe('/dashboard');
        }
    });

    it('builds the sign-in link that comes back to a page', () => {
        expect(loginHref('/dashboard/comms?seller=ana')).toBe('/login?from=%2Fdashboard%2Fcomms%3Fseller%3Dana');
        expect(loginHref('//evil.com')).toBe('/login');
    });
});

describe('LoginForm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        search = new URLSearchParams();
    });

    it('signs a client in and goes to the dashboard', async () => {
        api.login.mockResolvedValue({});
        api.getMe.mockResolvedValue({ is_staff: false });
        const user = userEvent.setup();
        render(<LoginForm />);
        await signIn(user);
        await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard'));
        expect(api.login).toHaveBeenCalledWith('ada', 'secret-pass');
    });

    it('returns a client to ?from after signing in', async () => {
        search = new URLSearchParams('from=/dashboard/comms?seller=SLR-001');
        api.login.mockResolvedValue({});
        api.getMe.mockResolvedValue({ is_staff: false });
        const user = userEvent.setup();
        render(<LoginForm />);
        await signIn(user);
        await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/comms?seller=SLR-001'));
        expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute(
            'href',
            '/admin/register?from=%2Fdashboard%2Fcomms%3Fseller%3DSLR-001',
        );
    });

    it('asks for the 2FA code, then sends it', async () => {
        search = new URLSearchParams('from=/admin/billing');
        api.login
            .mockRejectedValueOnce(Object.assign(new Error('otp'), { status: 401, data: { requires_otp: true } }))
            .mockResolvedValueOnce({});
        api.getMe.mockResolvedValue({ is_staff: true });
        const user = userEvent.setup();
        render(<LoginForm />);
        await signIn(user);

        const code = await screen.findByLabelText('Authentication code');
        // The code screen asks for the code only.
        expect(screen.queryByLabelText('Email or username')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
        expect(screen.getByText('ada')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /verify and sign in/i }));
        expect(await screen.findByText(/6-digit code from your authenticator app/i, { selector: '[data-slot="form-message"]' })).toBeInTheDocument();

        await user.type(code, '123456');
        await user.click(screen.getByRole('button', { name: /verify and sign in/i }));
        await waitFor(() => expect(api.login).toHaveBeenLastCalledWith('ada', 'secret-pass', '123456'));
        await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/billing'));
    });

    it('shows a wrong code on the code screen, and going back forgets the password', async () => {
        api.login
            .mockRejectedValueOnce(Object.assign(new Error('otp'), { status: 401, data: { requires_otp: true } }))
            .mockRejectedValueOnce(Object.assign(new Error('Bad request'), { status: 400, data: { otp: ['Invalid OTP token'] } }));
        const user = userEvent.setup();
        render(<LoginForm />);
        await signIn(user);

        await user.type(await screen.findByLabelText('Authentication code'), '000000');
        await user.click(screen.getByRole('button', { name: /verify and sign in/i }));
        expect(await screen.findByText('Invalid OTP token')).toBeInTheDocument();
        expect(push).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: /use a different account/i }));
        expect(await screen.findByLabelText('Email or username')).toHaveValue('ada');
        expect(screen.getByLabelText('Password')).toHaveValue('');
    });

    it('shows the server message on bad credentials', async () => {
        api.login.mockRejectedValue(Object.assign(new Error('No active account found with the given credentials'), { status: 401, data: {} }));
        const user = userEvent.setup();
        render(<LoginForm />);
        await signIn(user);
        expect(await screen.findByText('No active account found with the given credentials')).toBeInTheDocument();
        expect(push).not.toHaveBeenCalled();
    });

    it('offers to continue when already signed in', async () => {
        localStorage.setItem('access_token', 'a.b.c');
        api.getMe.mockResolvedValue({ is_staff: false, username: 'ada', first_name: 'Ada', last_name: 'Lovelace' });
        render(<LoginForm />);
        expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /open your dashboard/i })).toBeInTheDocument();
    });

    it('shows and hides the password', async () => {
        const user = userEvent.setup();
        render(<LoginForm />);
        const password = await screen.findByLabelText('Password');
        expect(password).toHaveAttribute('type', 'password');
        await user.click(screen.getByRole('button', { name: /show password/i }));
        expect(password).toHaveAttribute('type', 'text');
        await user.click(screen.getByRole('button', { name: /hide password/i }));
        expect(password).toHaveAttribute('type', 'password');
    });

    it('asks for both fields before calling the server', async () => {
        const user = userEvent.setup();
        render(<LoginForm />);
        await user.click(await screen.findByRole('button', { name: /^sign in$/i }));
        expect(await screen.findByText('Enter your email or username.')).toBeInTheDocument();
        expect(screen.getByText('Enter your password.')).toBeInTheDocument();
        expect(api.login).not.toHaveBeenCalled();
    });

    it('does not pretend to send a reset link', async () => {
        const user = userEvent.setup();
        render(<LoginForm />);
        await user.click(await screen.findByRole('button', { name: /forgot password/i }));
        expect(screen.getByText(/resetting by email isn't available yet/i)).toBeInTheDocument();
        expect(screen.queryByText(/reset link in your inbox/i)).not.toBeInTheDocument();
    });
});
