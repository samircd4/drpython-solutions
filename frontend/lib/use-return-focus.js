'use client';

import { useRef } from 'react';

/**
 * The element to return to. A dialog opened from a dropdown item ("Delete…" in a row ⋯ menu)
 * sees the menu item as active, but the menu unmounts as it closes, so use the button that
 * opened the menu instead (Radix links it to the menu with aria-controls).
 */
function openerOf(el) {
    const menu = el?.closest?.('[role="menu"]');
    if (!menu?.id) return el;
    return document.querySelector(`[aria-controls="${CSS.escape(menu.id)}"]`) ?? el;
}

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
            opener.current = typeof document !== 'undefined' ? openerOf(document.activeElement) : null;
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
