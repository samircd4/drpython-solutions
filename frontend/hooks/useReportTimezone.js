'use client';

import { useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

const SENT_KEY = 'reported_timezone';

export function browserTimezone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
        return null;
    }
}

/**
 * Tell the API which timezone this signed-in user is in, so staff can see their local time.
 * Sent at most once per browser session per timezone, and skipped when the profile already has it.
 */
export function useReportTimezone(currentUser) {
    const { mutate } = useMutation({ mutationFn: (tz) => api.updateMyTimezone(tz) });
    const stored = currentUser?.client_profile?.timezone ?? currentUser?.seller_profile?.timezone;
    const userId = currentUser?.id;

    useEffect(() => {
        if (!userId) return;
        const tz = browserTimezone();
        if (!tz || tz === stored) return;
        const key = `${SENT_KEY}:${userId}`;
        if (window.sessionStorage.getItem(key) === tz) return;
        window.sessionStorage.setItem(key, tz);
        mutate(tz);
    }, [userId, stored, mutate]);
}
