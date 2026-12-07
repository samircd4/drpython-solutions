'use client';

import { useSyncExternalStore } from 'react';

// The last active role (buyer or seller), remembered so a reload paints the right mode
// before /auth/me answers. The server copy on the user is the source of truth.
const KEY = 'active_role';
const EVENT = 'drpython:active-role';

export function getStoredActiveRole() {
    try {
        return localStorage.getItem(KEY) || 'buyer';
    } catch {
        return 'buyer';
    }
}

export function setStoredActiveRole(role) {
    if (!role) return;
    try {
        localStorage.setItem(KEY, role);
    } catch {
        // Storage blocked: the in-memory user still carries the role.
    }
    window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange) {
    window.addEventListener('storage', onChange);
    window.addEventListener(EVENT, onChange);
    return () => {
        window.removeEventListener('storage', onChange);
        window.removeEventListener(EVENT, onChange);
    };
}

/**
 * The stored role, hydration-safe: the server render and the first client render both see
 * 'buyer', then React re-renders with the stored value. Reading localStorage in a useState
 * initializer instead made the server say "Client" and the browser say "Seller".
 */
export function useStoredActiveRole() {
    return useSyncExternalStore(subscribe, getStoredActiveRole, () => 'buyer');
}
