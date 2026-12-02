import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAdminSession } from './useAdminSession';

const router = { replace: vi.fn(), push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/api', () => ({ api: { getMe: vi.fn(), logout: vi.fn() } }));

let client;
function wrapper({ children }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useAdminSession', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    });

    it('returns the staff user', async () => {
        api.getMe.mockResolvedValue({ id: 1, is_staff: true });
        const { result } = renderHook(() => useAdminSession(), { wrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.user).toEqual({ id: 1, is_staff: true });
        expect(router.replace).not.toHaveBeenCalled();
    });

    it('sends a signed-out user to the admin login and keeps the shell loading', async () => {
        api.getMe.mockRejectedValue(Object.assign(new Error('401'), { status: 401 }));
        const { result } = renderHook(() => useAdminSession(), { wrapper });
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin/login'));
        expect(result.current.isLoading).toBe(true);
    });

    it('sends a non-staff user to the admin login', async () => {
        api.getMe.mockResolvedValue({ id: 2, is_staff: false });
        renderHook(() => useAdminSession(), { wrapper });
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin/login'));
    });

    it('logout clears the query cache even if the server call fails', async () => {
        api.getMe.mockResolvedValue({ id: 1, is_staff: true });
        api.logout.mockRejectedValue(new Error('offline'));
        const { result } = renderHook(() => useAdminSession(), { wrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        await act(() => result.current.logout());
        expect(client.getQueryCache().getAll()).toHaveLength(0);
        expect(router.push).toHaveBeenCalledWith('/');
    });
});
