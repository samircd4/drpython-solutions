import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RegisterForm from './RegisterForm';
import { api } from '@/lib/api';
import { detectCountry } from '@/lib/geo';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/geo', () => ({ detectCountry: vi.fn().mockResolvedValue('Bangladesh') }));
vi.mock('@/lib/api', () => ({ api: { register: vi.fn(), googleLogin: vi.fn(), getMe: vi.fn(), checkUsername: vi.fn().mockResolvedValue({ available: true }) } }));

async function fill(user) {
    await user.type(screen.getByLabelText('First name'), 'Ada');
    await user.type(screen.getByLabelText('Last name'), 'Lovelace');
    await user.type(screen.getByLabelText('Username'), 'ada');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'long-enough-1');
    await user.clear(screen.getByLabelText('Country (optional)'));
    await user.click(screen.getByRole('button', { name: /create account/i }));
}

describe('RegisterForm', () => {
    beforeEach(() => vi.clearAllMocks());

    it('validates required fields', async () => {
        const user = userEvent.setup();
        render(<RegisterForm />);
        await user.click(screen.getByRole('button', { name: /create account/i }));
        expect(await screen.findByText('Enter your first name.')).toBeInTheDocument();
        expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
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
                password: 'long-enough-1',
                company_name: '',
                country: '',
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
    it('fills the detected country', async () => {
        render(<RegisterForm />);
        await waitFor(() => expect(screen.getByLabelText('Country (optional)')).toHaveValue('Bangladesh'));
    });

    it('never overwrites a country the user already typed', async () => {
        let resolve;
        detectCountry.mockReturnValueOnce(new Promise((r) => (resolve = r)));
        const user = userEvent.setup();
        render(<RegisterForm />);
        await user.type(screen.getByLabelText('Country (optional)'), 'Canada');
        resolve('Bangladesh');
        await waitFor(() => expect(detectCountry).toHaveBeenCalled());
        expect(screen.getByLabelText('Country (optional)')).toHaveValue('Canada');
    });
});
