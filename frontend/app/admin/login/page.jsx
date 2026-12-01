import { Suspense } from 'react';
import LoginForm from '@/components/auth/LoginForm';

export const metadata = {
    title: 'Sign in',
    robots: { index: false, follow: false },
};

// LoginForm reads ?from= with useSearchParams, so it sits in a Suspense boundary.
export default function AdminLoginPage() {
    return (
        <Suspense fallback={<div className="theme-light min-h-screen bg-background" />}>
            <LoginForm />
        </Suspense>
    );
}
