'use client';

import { useCallback, useRef } from 'react';

/**
 * Radix only returns focus on close when a dialog is opened by its own <DialogTrigger>.
 * Controlled dialogs opened from a plain button (share, order) would drop focus on <body>.
 * Spread the result on DialogContent/SheetContent: it remembers what had focus when the
 * dialog opened (onOpenAutoFocus runs before focus moves inside) and restores it on close.
 */
export function useReturnFocus() {
    const ref = useRef(null);

    const onOpenAutoFocus = useCallback(() => {
        ref.current = typeof document !== 'undefined' ? document.activeElement : null;
    }, []);

    const onCloseAutoFocus = useCallback((event) => {
        const el = ref.current;
        if (el && typeof el.focus === 'function' && el.isConnected) {
            event.preventDefault();
            el.focus();
        }
        ref.current = null;
    }, []);

    return { onOpenAutoFocus, onCloseAutoFocus };
}
