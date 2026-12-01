'use client';

import { api, isAuthenticated } from '@/lib/api';

// Saved ("favorite") services. localStorage is the source of truth for the UI so
// anonymous visitors can save too; signed-in users are synced with the backend.
// Any change dispatches `savedServicesChanged` so every subscriber re-renders.

export const SAVED_SERVICES_KEY = 'drpython_saved_services';
export const SAVED_SERVICES_EVENT = 'savedServicesChanged';

/** Raw stored string (a stable snapshot for useSyncExternalStore). */
export function readSavedRaw() {
    if (typeof window === 'undefined') return '[]';
    try {
        return window.localStorage.getItem(SAVED_SERVICES_KEY) || '[]';
    } catch {
        return '[]';
    }
}

export function parseSaved(raw) {
    try {
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list.map(String) : [];
    } catch {
        return [];
    }
}

export function getSavedServices() {
    return parseSaved(readSavedRaw());
}

function writeSaved(ids) {
    try {
        window.localStorage.setItem(SAVED_SERVICES_KEY, JSON.stringify(ids));
    } catch {
        /* private mode or storage full: keep working in memory only */
    }
    window.dispatchEvent(new CustomEvent(SAVED_SERVICES_EVENT, { detail: ids }));
}

/** Subscribe to saved-services changes in this tab and in other tabs. */
export function subscribeSaved(callback) {
    const onStorage = (e) => {
        if (e.key === SAVED_SERVICES_KEY) callback();
    };
    window.addEventListener(SAVED_SERVICES_EVENT, callback);
    window.addEventListener('storage', onStorage);
    return () => {
        window.removeEventListener(SAVED_SERVICES_EVENT, callback);
        window.removeEventListener('storage', onStorage);
    };
}

/** Toggle locally, then sync with the backend when signed in. Returns the new saved state. */
export function toggleSavedService(serviceId) {
    if (typeof window === 'undefined' || !serviceId) return false;
    const id = String(serviceId);
    const saved = getSavedServices();
    const isNowSaved = !saved.includes(id);
    writeSaved(isNowSaved ? [...saved, id] : saved.filter((s) => s !== id));

    if (isAuthenticated()) {
        api.toggleServiceFavorite(id).catch(() => {
            /* offline or session expired: the local list still reflects the click */
        });
    }
    return isNowSaved;
}

/** Replace the local list with the signed-in user's server favorites. No-op when signed out. */
export async function syncSavedServicesFromServer() {
    if (!isAuthenticated()) return getSavedServices();
    try {
        const data = await api.getFavoriteServices();
        if (Array.isArray(data?.favorites)) {
            const ids = data.favorites.map(String);
            writeSaved(ids);
            return ids;
        }
    } catch {
        /* keep the local list */
    }
    return getSavedServices();
}
