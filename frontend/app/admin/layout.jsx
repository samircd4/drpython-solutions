import AdminLayoutClient from '@/components/admin/AdminLayoutClient';

// Server wrapper so the private area can send noindex; the shell itself is a client component.
export const metadata = {
    robots: { index: false, follow: false },
};

export default function AdminLayout({ children }) {
    return <AdminLayoutClient>{children}</AdminLayoutClient>;
}
