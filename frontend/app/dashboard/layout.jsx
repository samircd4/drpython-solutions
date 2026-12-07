import DashboardLayoutClient from '@/components/dashboard/DashboardLayoutClient';

// Server wrapper so the private area can send noindex; the shell itself is a client component.
export const metadata = {
    robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }) {
    return <DashboardLayoutClient>{children}</DashboardLayoutClient>;
}
