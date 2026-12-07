'use client';

import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
        <div className="px-3 pb-4 lg:px-6">
            <Alert variant="warning" role="status">
                <KeyRound aria-hidden="true" />
                <AlertTitle>Set a password for your account</AlertTitle>
                <AlertDescription className="gap-3 sm:flex sm:items-center sm:justify-between">
                    <p>
                        Your account was created at checkout. Set a password so you can sign in again with{' '}
                        <span className="break-all">{currentUser.email}</span>.
                    </p>
                    <Button size="sm" onClick={onSetPassword} className="shrink-0 cursor-pointer">
                        Set password
                    </Button>
                </AlertDescription>
            </Alert>
        </div>
    );
}
