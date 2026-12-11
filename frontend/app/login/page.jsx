import { Suspense } from 'react';
import LoginForm from '@/components/auth/LoginForm';

export const metadata = {
    title: 'Sign in',
    robots: { index: false, follow: false },
};

// The public sign-in URL. Same page as /admin/login, which stays for existing links and redirects.
// LoginForm reads ?from= with useSearchParams, so it sits in a Suspense boundary.
export default function LoginPage() {
    return (
        <Suspense fallback={<div className="theme-light min-h-screen bg-background" />}>
            <LoginForm />
        </Suspense>
    );
}
