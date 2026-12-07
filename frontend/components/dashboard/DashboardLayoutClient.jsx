'use client';

import { Suspense, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { DashboardProvider } from '@/hooks/useDashboard';
import useDashboard, { useDashboardData } from '@/hooks/useDashboard';
import { useReportTimezone } from '@/hooks/useReportTimezone';
import AppShell from '@/components/shell/AppShell';
import DashboardSidebar, { dashboardNav } from '@/components/dashboard/Sidebar';
import DashboardTopbar from '@/components/dashboard/Topbar';
import { Toaster } from '@/components/ui/sonner';

// Inner layout reads from the shared context provided by DashboardProvider above.
function DashboardLayoutInner({ children }) {
    const {
        currentUser,
        activeRole,
        handleLogout,
        handleSwitchRole,
        hasUnreadComms,
    } = useDashboard();
    const { pendingInvoiceCount, pendingProposalCount } = useDashboardData();
    useReportTimezone(currentUser);

    const isSellerMode = activeRole === 'seller';
    const theme = isSellerMode ? 'theme-seller' : 'theme-client';

    // Dialogs, sheets, menus and toasts portal into <body>, outside this tree: give them the area theme.
    useEffect(() => {
        document.body.classList.add(theme);
        return () => document.body.classList.remove(theme);
    }, [theme]);

    return (
        <AppShell
            className={theme}
            header={
                <DashboardTopbar
                    currentUser={currentUser}
                    isSellerMode={isSellerMode}
                    navItems={dashboardNav({ isSellerMode })}
                />
            }
            sidebar={
                <DashboardSidebar
                    isSellerMode={isSellerMode}
                    currentUser={currentUser}
                    onSwitchRole={handleSwitchRole}
                    handleLogout={handleLogout}
                    pendingInvoiceCount={pendingInvoiceCount}
                    pendingProposalCount={pendingProposalCount}
                    hasUnreadComms={hasUnreadComms}
                />
            }
            after={<Toaster position="bottom-right" richColors closeButton />}
        >
            <div className="flex flex-1 flex-col pt-3 lg:pt-6">{children}</div>
        </AppShell>
    );
}

function DashboardFallback() {
    return (
        <div className="flex min-h-svh items-center justify-center bg-background text-muted-foreground" aria-busy="true">
            <Loader2 className="size-8 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <span className="sr-only">Loading dashboard…</span>
        </div>
    );
}

// Outer layout provides the single shared state for the entire dashboard subtree.
export default function DashboardLayoutClient({ children }) {
    return (
        <Suspense fallback={<DashboardFallback />}>
            <DashboardProvider>
                <DashboardLayoutInner>{children}</DashboardLayoutInner>
            </DashboardProvider>
        </Suspense>
    );
}
