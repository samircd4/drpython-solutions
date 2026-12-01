'use client';

import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

// hl=en: button text in English like the rest of the site (also set per button via locale).
const GSI_SRC = 'https://accounts.google.com/gsi/client?hl=en';

/**
 * Google's own "Continue with Google" button (Google Identity Services).
 * Renders nothing when NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't set. `onCredential`
 * receives the ID token; the page posts it to /auth/google/ (which also creates
 * new accounts), so this one button serves both sign-in and sign-up.
 */
export default function GoogleSignInButton({ onCredential, loading = false, text = 'continue_with' }) {
    const ref = useRef(null);
    const callbackRef = useRef(onCredential);
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

    useEffect(() => {
        callbackRef.current = onCredential;
    }, [onCredential]);

    useEffect(() => {
        if (!clientId) return undefined;

        const init = () => {
            if (!window.google?.accounts?.id || !ref.current) return;
            window.google.accounts.id.initialize({
                client_id: clientId,
                callback: (response) => callbackRef.current?.(response.credential),
                auto_select: false,
                cancel_on_tap_outside: true,
            });
            ref.current.innerHTML = '';
            const width = ref.current.parentElement?.clientWidth || 360;
            window.google.accounts.id.renderButton(ref.current, {
                type: 'standard',
                theme: 'outline',
                size: 'large',
                text,
                shape: 'pill',
                logo_alignment: 'center',
                locale: 'en', // match the site language instead of the visitor's Google locale
                width: Math.min(width, 400),
            });
        };

        if (window.google?.accounts?.id) {
            init();
            return undefined;
        }
        let script = document.querySelector(`script[src="${GSI_SRC}"]`);
        if (!script) {
            script = document.createElement('script');
            script.src = GSI_SRC;
            script.async = true;
            script.defer = true;
            document.head.appendChild(script);
        }
        script.addEventListener('load', init);
        return () => script.removeEventListener('load', init);
    }, [clientId, text]);

    if (!clientId) return null;

    return (
        <div className="flex min-h-11 max-w-full justify-center overflow-hidden">
            {loading ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Connecting to Google…
                </p>
            ) : null}
            <div ref={ref} className={loading ? 'hidden' : undefined} />
        </div>
    );
}
