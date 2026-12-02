'use client';

import { useEffect, useState } from 'react';

/**
 * The current date and time, refreshed on each minute boundary, so chat day
 * labels ("Today", "Yesterday") and clocks roll over without a reload.
 */
export function useNow() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        let interval;
        const timeout = setTimeout(() => {
            setNow(new Date());
            interval = setInterval(() => setNow(new Date()), 60_000);
        }, 60_000 - (Date.now() % 60_000));
        return () => {
            clearTimeout(timeout);
            clearInterval(interval);
        };
    }, []);
    return now;
}
