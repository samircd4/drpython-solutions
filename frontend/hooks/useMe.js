'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

/**
 * Current user, or null when signed out. Only queries when an access token is
 * stored, so anonymous visitors make no request. The token check runs after
 * mount so the server and first client render agree (both "signed out").
 */
export function useMe() {
    const [hasToken, setHasToken] = useState(false);

    useEffect(() => {
        try {
            // Reading localStorage is a sync with an external system; runs once after mount.
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setHasToken(Boolean(window.localStorage.getItem('access_token')));
        } catch {
            setHasToken(false);
        }
    }, []);

    return useQuery({
        queryKey: queryKeys.me,
        // A failed refresh (e.g. right after sign-out) resolves undefined; the cache needs null.
        queryFn: async () => (await api.getMe()) ?? null,
        enabled: hasToken,
        retry: false,
    });
}
