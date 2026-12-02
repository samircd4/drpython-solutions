'use client';

import { useRef } from 'react';

/**
 * Return focus to whatever opened a Radix Dialog / AlertDialog / Sheet when it closes.
 *
 * On close, Radix modals cancel the browser's focus restore and focus their own *trigger*. Our
 * dialogs are mostly opened from state (`open={x}`), with no Trigger, so focus fell to <body>
 * and keyboard users lost their place. `onOpenAutoFocus` fires before focus moves into the
 * dialog, so the active element at that moment is the opener. Callers' own handlers run first
 * and can still preventDefault to take over.
 */
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus } = {}) {
    const opener = useRef(null);
    return {
        onOpenAutoFocus: (event) => {
            opener.current = typeof document !== 'undefined' ? document.activeElement : null;
            onOpenAutoFocus?.(event);
        },
        onCloseAutoFocus: (event) => {
            onCloseAutoFocus?.(event);
            if (event.defaultPrevented) return;
            const el = opener.current;
            opener.current = null;
            if (el && el !== document.body && el.isConnected && typeof el.focus === 'function') {
                event.preventDefault();
                el.focus();
            }
        },
    };
}
