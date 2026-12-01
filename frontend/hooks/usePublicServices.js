'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import {
    parseSaved,
    readSavedRaw,
    subscribeSaved,
    syncSavedServicesFromServer,
    toggleSavedService,
} from '@/lib/saved-services';

const toList = (data) => (Array.isArray(data) ? data : data?.results ?? []);

/** Published marketplace services. Returns a plain array. */
export function usePublicServices(filters = {}) {
    return useQuery({
        queryKey: queryKeys.public.services(filters),
        queryFn: () => api.getPublicServices(filters),
        select: toList,
    });
}

/**
 * One published service by id or slug. A 404 is final, so it isn't retried.
 * Each GET counts a view, so the server page passes `initialData` and the client doesn't refetch.
 */
export function usePublicService(idOrSlug, initialData) {
    return useQuery({
        queryKey: queryKeys.public.service(idOrSlug),
        queryFn: () => api.getPublicService(idOrSlug),
        enabled: Boolean(idOrSlug),
        initialData: initialData ?? undefined,
        staleTime: initialData ? Infinity : 0,
        retry: (count, err) => err?.status !== 404 && count < 1,
    });
}

const serverSnapshot = () => '[]';

/**
 * Saved service ids from localStorage, live across components and tabs.
 * On first mount it pulls the signed-in user's favorites from the backend.
 * The server snapshot is empty so SSR and the first client render agree.
 */
export function useSavedServices({ syncFromServer = false } = {}) {
    const raw = useSyncExternalStore(subscribeSaved, readSavedRaw, serverSnapshot);
    const ids = useMemo(() => parseSaved(raw), [raw]);

    useEffect(() => {
        if (syncFromServer) syncSavedServicesFromServer();
    }, [syncFromServer]);

    const isSaved = useCallback((id) => id != null && ids.includes(String(id)), [ids]);

    return { ids, count: ids.length, isSaved, toggle: toggleSavedService };
}
