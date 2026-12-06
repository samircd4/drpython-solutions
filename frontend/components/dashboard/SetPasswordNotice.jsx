'use client';

import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Shown to accounts created by guest checkout, which have no password yet (security fix R1).
 * Without one they can only get back in through Google sign-in.
 */
export default function SetPasswordNotice({ currentUser, onSetPassword }) {
    const [dismissed, setDismissed] = useState(false);

    // components/settings/PasswordCard fires this after a successful first password set.
    useEffect(() => {
        const hide = () => setDismissed(true);
        window.addEventListener('drpython:password-set', hide);
        return () => window.removeEventListener('drpython:password-set', hide);
    }, []);

    if (dismissed || currentUser?.has_usable_password !== false) return null;

    return (
        <div className="px-3 lg:px-6 pb-4">
            <div
                role="status"
                className="flex flex-col gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-amber-100 sm:flex-row sm:items-center sm:justify-between"
            >
                <div className="flex items-start gap-3">
                    <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <div>
                        <p className="text-sm font-semibold">Set a password for your account</p>
                        <p className="text-xs text-amber-100/80">
                            Your account was created at checkout. Set a password so you can sign in again with {currentUser.email}.
                        </p>
                    </div>
                </div>
                <Button size="sm" onClick={onSetPassword} className="shrink-0">
                    Set password
                </Button>
            </div>
        </div>
    );
}
