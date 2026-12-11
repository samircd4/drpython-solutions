import { Suspense } from 'react';
import RegisterForm from '@/components/auth/RegisterForm';

export const metadata = {
    title: 'Create an account',
    robots: { index: false, follow: false },
};

export default function AdminRegisterPage() {
    // RegisterForm reads ?from= with useSearchParams, so it sits in a Suspense boundary.
    return (
        <Suspense fallback={<div className="theme-light min-h-screen bg-background" />}>
            <RegisterForm />
        </Suspense>
    );
}
