'use client';

import PasswordCard from '@/components/settings/PasswordCard';
import SessionsCard from '@/components/settings/SessionsCard';
import TwoFactorCard from '@/components/settings/TwoFactorCard';

/** Password, two-factor sign-in and active sessions for the signed-in user (any role). */
export default function SecurityPanel({ user, onUserChange }) {
    return (
        <div className="max-w-2xl space-y-4">
            <PasswordCard user={user} />
            <TwoFactorCard user={user} onUserChange={onUserChange} />
            <SessionsCard />
        </div>
    );
}
