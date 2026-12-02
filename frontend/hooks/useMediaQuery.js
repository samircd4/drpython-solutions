'use client';

import { useCallback, useSyncExternalStore } from 'react';

/** True while `query` matches. The server snapshot is `serverValue` (default false). */
export function useMediaQuery(query, serverValue = false) {
    const subscribe = useCallback(
        (onChange) => {
            const mql = window.matchMedia(query);
            mql.addEventListener('change', onChange);
            return () => mql.removeEventListener('change', onChange);
        },
        [query],
    );
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(query).matches,
        () => serverValue,
    );
}
