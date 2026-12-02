'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

/**
 * Signed-in staff user for the admin shell. proxy.js already blocks non-staff on the
 * server; this is the client-side fallback (expired session → back to /admin/login).
 */
export function useAdminSession() {
    const router = useRouter();
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: queryKeys.me,
        queryFn: () => api.getMe(),
        retry: false,
    });

    const unauthorized = query.isError || (query.isSuccess && !query.data?.is_staff);

    useEffect(() => {
        if (unauthorized) router.replace('/admin/login');
    }, [unauthorized, router]);

    async function logout() {
        try {
            await api.logout();
        } catch {
            // Logging out locally still works if the server call fails.
        }
        queryClient.clear();
        router.push('/');
    }

    return { user: query.data ?? null, isLoading: query.isPending || unauthorized, logout };
}
