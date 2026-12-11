import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RegisterForm from './RegisterForm';
import { api } from '@/lib/api';
import { detectCountry } from '@/lib/geo';

const push = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), useSearchParams: () => search }));
vi.mock('@/lib/geo', () => ({ detectCountry: vi.fn().mockResolvedValue('Bangladesh') }));
vi.mock('@/lib/api', () => ({ api: { register: vi.fn(), googleLogin: vi.fn(), getMe: vi.fn(), checkUsername: vi.fn().mockResolvedValue({ available: true }) } }));

async function fill(user) {
    await user.type(screen.getByLabelText('First name'), 'Ada');
    await user.type(screen.getByLabelText('Last name'), 'Lovelace');
    await user.type(screen.getByLabelText('Username'), 'ada');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'Long-enough-1');
    await user.type(screen.getByLabelText('Confirm password'), 'Long-enough-1');
    await user.click(screen.getByRole('button', { name: /create account/i }));
}

describe('RegisterForm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        search = new URLSearchParams();
    });

    it('keeps ?from: back to that page after signing up, and on the Sign in link', async () => {
        search = new URLSearchParams('from=/dashboard/comms?seller=ana');
        api.register.mockResolvedValue({});
        const user = userEvent.setup();
        render(<RegisterForm />);
        expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?from=%2Fdashboard%2Fcomms%3Fseller%3Dana');
        await fill(user);
        await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/comms?seller=ana'), { timeout: 3000 });
    });

    it('validates required fields', async () => {
        const user = userEvent.setup();
        render(<RegisterForm />);
        await user.click(screen.getByRole('button', { name: /create account/i }));
        expect(await screen.findByText('Enter your first name.')).toBeInTheDocument();
        expect(screen.getByText('Your password needs everything in the list below.')).toBeInTheDocument();
        expect(api.register).not.toHaveBeenCalled();
    });

    it('registers with the same fields as before', async () => {
        api.register.mockResolvedValue({});
        const user = userEvent.setup();
        render(<RegisterForm />);
        await fill(user);
        await waitFor(() =>
            expect(api.register).toHaveBeenCalledWith({
                first_name: 'Ada',
                last_name: 'Lovelace',
                username: 'ada',
                email: 'ada@example.com',
                password: 'Long-enough-1',
                company_name: '',
                country: 'Bangladesh', // auto-detected, no visible field
            }),
        );
        expect(await screen.findByRole('heading', { name: 'Account created' })).toBeInTheDocument();
    });

    it('puts DRF field errors on the fields', async () => {
        api.register.mockRejectedValue(
            Object.assign(new Error('Bad request'), { status: 400, data: { username: ['A user with that username already exists.'] } }),
        );
        const user = userEvent.setup();
        render(<RegisterForm />);
        await fill(user);
        expect(await screen.findByText('A user with that username already exists.')).toBeInTheDocument();
    });
});

describe('RegisterForm username check', () => {
    beforeEach(() => vi.clearAllMocks());

    it('flags a taken username when the field loses focus', async () => {
        api.checkUsername = vi.fn().mockResolvedValue({ available: false, message: 'Username is already taken.' });
        const user = userEvent.setup();
        render(<RegisterForm />);
        await user.type(screen.getByLabelText('Username'), 'ada');
        await user.tab();
        expect(api.checkUsername).toHaveBeenCalledWith('ada');
        expect(await screen.findByText('Username is already taken.')).toBeInTheDocument();
    });

    it('confirms an available username', async () => {
        api.checkUsername = vi.fn().mockResolvedValue({ available: true });
        const user = userEvent.setup();
        render(<RegisterForm />);
        await user.type(screen.getByLabelText('Username'), 'ada_new');
        await user.tab();
        expect(await screen.findByText('Username is available.')).toBeInTheDocument();
    });
});

describe('RegisterForm country detection', () => {
    beforeEach(() => vi.clearAllMocks());

    it('has no visible country field', () => {
        render(<RegisterForm />);
        expect(screen.queryByLabelText(/country/i)).not.toBeInTheDocument();
    });

    it('sends an empty country when detection fails', async () => {
        detectCountry.mockResolvedValueOnce('');
        api.register.mockResolvedValue({});
        const user = userEvent.setup();
        render(<RegisterForm />);
        await waitFor(() => expect(detectCountry).toHaveBeenCalled());
        await fill(user);
        await waitFor(() => expect(api.register).toHaveBeenCalledWith(expect.objectContaining({ country: '' })));
    });
});

describe('RegisterForm password checklist', () => {
    beforeEach(() => vi.clearAllMocks());
    const item = (label) => screen.getByText(label).closest('li');
    const pwInput = () => screen.getByLabelText('Password', { selector: 'input' });

    it('ticks each rule as the password is typed', async () => {
        const user = userEvent.setup();
        render(<RegisterForm />);
        const rules = ['At least 8 characters', 'One capital letter', 'One small letter', 'One number', 'One symbol'];
        for (const label of rules) expect(item(label)).toHaveTextContent('not yet');
        await user.type(pwInput(), 'abc');
        expect(item('One small letter')).toHaveTextContent('done');
        expect(item('One capital letter')).toHaveTextContent('not yet');
        await user.type(pwInput(), 'D12');
        expect(item('One capital letter')).toHaveTextContent('done');
        expect(item('One number')).toHaveTextContent('done');
        await user.type(pwInput(), '!xy');
        for (const label of rules) expect(item(label)).toHaveTextContent('done');
    });

    it('shows when the confirmation matches', async () => {
        const user = userEvent.setup();
        render(<RegisterForm />);
        await user.type(pwInput(), 'Secure#2026');
        await user.type(screen.getByLabelText('Confirm password'), 'Secure#202');
        expect(screen.getByText('Passwords must match')).toBeInTheDocument();
        await user.type(screen.getByLabelText('Confirm password'), '6');
        expect(screen.getByText('Passwords match')).toBeInTheDocument();
    });

    it('blocks submit until every rule is met, and never sends the confirmation', async () => {
        api.register.mockResolvedValue({});
        const user = userEvent.setup();
        render(<RegisterForm />);
        await user.type(screen.getByLabelText('First name'), 'Ada');
        await user.type(screen.getByLabelText('Last name'), 'Lovelace');
        await user.type(screen.getByLabelText('Username'), 'ada');
        await user.type(screen.getByLabelText('Email'), 'ada@example.com');
        await user.type(pwInput(), 'longpassword1');
        await user.type(screen.getByLabelText('Confirm password'), 'longpassword1');
        await user.click(screen.getByRole('button', { name: /create account/i }));
        expect(await screen.findByText('Your password needs everything in the list below.')).toBeInTheDocument();
        expect(api.register).not.toHaveBeenCalled();

        await user.clear(pwInput());
        await user.type(pwInput(), 'Longpassword1!');
        await user.clear(screen.getByLabelText('Confirm password'));
        await user.type(screen.getByLabelText('Confirm password'), 'Longpassword1!');
        await user.click(screen.getByRole('button', { name: /create account/i }));
        await waitFor(() => expect(api.register).toHaveBeenCalledTimes(1));
        expect(api.register.mock.calls[0][0]).not.toHaveProperty('confirm_password');
    });
});
