import RegisterForm from '@/components/auth/RegisterForm';

export const metadata = {
    title: 'Create an account',
    robots: { index: false, follow: false },
};

export default function AdminRegisterPage() {
    return <RegisterForm />;
}
