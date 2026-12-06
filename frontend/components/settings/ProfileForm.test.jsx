import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { renderAdmin } from '@/test/admin-utils';
import ProfileForm from './ProfileForm';

vi.mock('@/lib/api', () => ({
    api: { updateMe: vi.fn(), checkUsername: vi.fn() },
    getFullAvatarUrl: (u) => u,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const user = {
    id: 7,
    first_name: 'Ada',
    last_name: 'Lovelace',
    username: 'ada',
    email: 'ada@example.com',
    is_staff: true,
    date_joined: '2026-01-02T00:00:00Z',
    avatar: null,
};

describe('ProfileForm', { timeout: 15000 }, () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.checkUsername.mockResolvedValue({ available: true, message: 'Username is available.' });
    });

    it('keeps Save disabled until something changes', () => {
        renderAdmin(<ProfileForm user={user} />);
        expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
        expect(screen.getByText('Staff')).toBeInTheDocument();
    });

    it('sends only the changed fields and writes the saved user to the cache', async () => {
        const saved = { ...user, first_name: 'Augusta' };
        api.updateMe.mockResolvedValue(saved);
        const onUserChange = vi.fn();
        const ui = userEvent.setup({ delay: null });
        const { client } = renderAdmin(<ProfileForm user={user} onUserChange={onUserChange} />);

        const first = screen.getByLabelText('First name');
        await ui.clear(first);
        await ui.type(first, 'Augusta');
        await ui.click(screen.getByRole('button', { name: 'Save changes' }));

        await waitFor(() => expect(api.updateMe).toHaveBeenCalledWith({ first_name: 'Augusta' }));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Profile saved'));
        expect(onUserChange).toHaveBeenCalledWith(saved);
        expect(client.getQueryData(queryKeys.me)).toEqual(saved);
        expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    });

    it('shows a taken username and refuses to save it', async () => {
        api.checkUsername.mockResolvedValue({ available: false, message: 'This username is already taken.' });
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<ProfileForm user={user} />);

        const field = screen.getByLabelText('Username');
        await ui.clear(field);
        await ui.type(field, 'grace');
        expect(await screen.findByText('This username is already taken.')).toBeInTheDocument();
        expect(api.checkUsername).toHaveBeenCalledWith('grace');

        await ui.click(screen.getByRole('button', { name: 'Save changes' }));
        expect(api.updateMe).not.toHaveBeenCalled();
    });

    it('puts server field errors on the field', async () => {
        api.updateMe.mockRejectedValue(Object.assign(new Error('Bad request'), { data: { email: ['Enter a valid email address.'] } }));
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<ProfileForm user={user} />);

        const email = screen.getByLabelText('Email');
        await ui.clear(email);
        await ui.type(email, 'ada@example.org');
        await ui.click(screen.getByRole('button', { name: 'Save changes' }));

        expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
        expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    });

    it('validates locally before sending', async () => {
        const ui = userEvent.setup({ delay: null });
        renderAdmin(<ProfileForm user={user} />);
        const field = screen.getByLabelText('Username');
        await ui.clear(field);
        await ui.type(field, 'a b');
        await ui.click(screen.getByRole('button', { name: 'Save changes' }));
        expect(await screen.findByText('Use letters, numbers and . @ + - _ only.')).toBeInTheDocument();
        expect(api.updateMe).not.toHaveBeenCalled();
    });
});
