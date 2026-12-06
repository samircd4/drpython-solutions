'use client';

import { useEffect } from 'react';

/** Warn before closing the tab or reloading with unsaved edits. In-app links are not blocked. */
export function useUnsavedWarning(dirty) {
    useEffect(() => {
        if (!dirty) return undefined;
        const onBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [dirty]);
}
