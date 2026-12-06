'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

// Account settings (profile, password, 2FA, sessions) for every role. The admin shell keeps
// the signed-in user in queryKeys.me; the client/seller dashboard keeps its own copy, so each
// hook that changes the user also calls `onUserChange(user)` for callers that need it.

const USERNAME_DEBOUNCE_MS = 300;

/** Debounced availability check for a username the user is typing. */
export function useUsernameAvailability(username, currentUsername) {
    const [debounced, setDebounced] = useState(username);
    useEffect(() => {
        const t = setTimeout(() => setDebounced(username), USERNAME_DEBOUNCE_MS);
        return () => clearTimeout(t);
    }, [username]);

    const name = (debounced || '').trim();
    const enabled = name.length >= 3 && name !== currentUsername;
    const check = useQuery({
        queryKey: queryKeys.account.usernameCheck(name),
        queryFn: () => api.checkUsername(name),
        enabled,
        retry: false,
        staleTime: 60_000,
    });

    // Nothing to report until typing settles on a name that isn't the user's own.
    if (!enabled || (username || '').trim() !== name) return { status: 'idle' };
    if (check.isFetching && !check.data) return { status: 'checking' };
    if (check.isError || !check.data) return { status: 'idle' }; // the server still checks on save
    return check.data.available
        ? { status: 'available', message: check.data.message }
        : { status: 'taken', message: check.data.message || 'This username is already taken.' };
}

function useSetUser(onUserChange) {
    const queryClient = useQueryClient();
    return (user) => {
        queryClient.setQueryData(queryKeys.me, user);
        onUserChange?.(user);
    };
}

/** PATCH /auth/me/ with only the changed fields (and a new avatar file, if any). */
export function useUpdateProfile({ onUserChange } = {}) {
    const setUser = useSetUser(onUserChange);
    return useMutation({
        mutationFn: (changes) => api.updateMe(changes),
        onSuccess: setUser,
    });
}

export function useChangePassword() {
    return useMutation({ mutationFn: (payload) => api.changePassword(payload) });
}

export function useOtpGenerate() {
    return useMutation({ mutationFn: () => api.otpGenerate() });
}

/** Verifies (turns on) or disables 2FA, then reloads the user so `otp_enabled` is current. */
export function useOtpChange(action, { onUserChange } = {}) {
    const setUser = useSetUser(onUserChange);
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (otp) => (action === 'enable' ? api.otpVerify({ otp }) : api.otpDisable({ otp })),
        onSuccess: async () => {
            setUser(await api.getMe());
            // Disabling 2FA revokes the other sessions on the server.
            queryClient.invalidateQueries({ queryKey: queryKeys.account.sessions });
        },
    });
}

export function useActiveSessions() {
    return useQuery({
        queryKey: queryKeys.account.sessions,
        queryFn: () => api.getActiveSessions(),
        select: (data) => (Array.isArray(data) ? data : []),
    });
}

export function useRevokeSession() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id) => api.revokeSession(id),
        onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.account.sessions }),
    });
}

export function useRevokeAllSessions() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => api.revokeAllSessions(),
        onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.account.sessions }),
    });
}
