'use client';

import { usePathname } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Chatbot from '@/components/Chatbot';

export default function LayoutWrapper({ children }) {
    const pathname = usePathname();
    const isDashboard = pathname?.startsWith('/dashboard');
    const isAdmin = pathname?.startsWith('/admin');
    const isAuth = pathname === '/login'; // full-screen sign-in, like /admin/login

    if (isDashboard || isAdmin || isAuth) {
        return (
            <main>{children}</main>
        );
    }

    return (
        <div className="theme-public">
            <Navbar />
            <main>{children}</main>
            <Footer />
            <Chatbot />
        </div>
    );
}
