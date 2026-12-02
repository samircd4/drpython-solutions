'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const USERNAME_DEBOUNCE_MS = 300;

/**
 * Personal-info form state for /admin/settings. `user` is the signed-in user from the
 * admin shell (queryKeys.me); saving writes the response back to that cache entry.
 */
export function useAdminSettings(user) {
    const queryClient = useQueryClient();
    const [firstName, setFirstName] = useState(user?.first_name ?? '');
    const [lastName, setLastName] = useState(user?.last_name ?? '');
    const [username, setUsername] = useState(user?.username ?? '');
    const [email, setEmail] = useState(user?.email ?? '');
    const [pendingAvatar, setPendingAvatar] = useState(null);
    const [debouncedUsername, setDebouncedUsername] = useState(username);
    const [saveSuccess, setSaveSuccess] = useState(false);

    useEffect(() => {
        const t = setTimeout(() => setDebouncedUsername(username), USERNAME_DEBOUNCE_MS);
        return () => clearTimeout(t);
    }, [username]);

    const usernameChanged = Boolean(debouncedUsername) && debouncedUsername !== user?.username;
    const usernameCheck = useQuery({
        queryKey: queryKeys.admin.usernameCheck(debouncedUsername),
        queryFn: () => api.checkUsername(debouncedUsername),
        enabled: usernameChanged,
        retry: false,
        staleTime: 60_000,
    });

    let usernameStatus = null;
    if (usernameChanged && username === debouncedUsername) {
        if (usernameCheck.isError) usernameStatus = { available: false, message: 'Error checking username.' };
        else usernameStatus = usernameCheck.data ?? null;
    }

    const save = useMutation({
        mutationFn: () => {
            const changes = {};
            if (firstName !== user?.first_name) changes.first_name = firstName;
            if (lastName !== user?.last_name) changes.last_name = lastName;
            if (username !== user?.username) changes.username = username;
            if (email !== user?.email) changes.email = email;
            if (pendingAvatar) changes.avatar = pendingAvatar;
            return api.updateMe(changes);
        },
        onSuccess: (updated) => {
            queryClient.setQueryData(queryKeys.me, updated);
            setPendingAvatar(null);
            setSaveSuccess(true);
            setTimeout(() => setSaveSuccess(false), 3000);
            toast.success('Settings saved');
        },
        onError: (err) => {
            toast.error(err?.message || 'Could not save your settings. Please try again.');
        },
    });

    return {
        firstName,
        setFirstName,
        lastName,
        setLastName,
        username,
        setUsername,
        email,
        setEmail,
        handleAvatarChange: setPendingAvatar,
        handleSaveSettings: () => save.mutate(),
        isSaving: save.isPending,
        saveSuccess,
        usernameStatus,
        usernameCheckLoading: usernameChanged && usernameCheck.isFetching,
    };
}
