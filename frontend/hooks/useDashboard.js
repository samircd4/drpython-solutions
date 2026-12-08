'use client';

import { createContext, useContext } from 'react';
import useAuthAndUser from './useAuthAndUser';
import { useChatUnread } from './useMemberChat';
import { useDashboardProjects } from './useDashboardProjects';
import { pendingBillingCounts, useDashboardBilling } from './useDashboardBilling';

// ─── Context ────────────────────────────────────────────────────────────────

const DashboardContext = createContext(null);

// ─── Provider ────────────────────────────────────────────────────────────────

export function DashboardProvider({ children }) {
    const value = useDashboardState();
    return (
        <DashboardContext.Provider value={value}>
            {children}
        </DashboardContext.Provider>
    );
}

// ─── Consumer hook ────────────────────────────────────────────────────────────

export default function useDashboard() {
    const ctx = useContext(DashboardContext);
    if (!ctx) {
        throw new Error('useDashboard must be used inside <DashboardProvider>');
    }
    return ctx;
}

/**
 * Projects and billing documents for the active role, once the user is known. Every caller shares
 * the same TanStack cache, so the layout, the tab page and the project page don't refetch.
 */
export function useDashboardData() {
    const { currentUser, activeRole } = useDashboard();
    const enabled = Boolean(currentUser);
    const projectsQuery = useDashboardProjects(activeRole, { enabled });
    const billing = useDashboardBilling(activeRole, projectsQuery.projects, { enabled });
    return {
        projects: projectsQuery.projects,
        projectsLoading: projectsQuery.isLoading,
        projectsError: projectsQuery.error,
        refetchProjects: projectsQuery.refetch,
        invoices: billing.invoices,
        proposals: billing.proposals,
        billingLoading: projectsQuery.isLoading || billing.isLoading,
        billingError: billing.error,
        refetchBilling: billing.refetch,
        ...pendingBillingCounts(billing.invoices, billing.proposals),
    };
}

// ─── Internal state hook (used only by DashboardProvider) ────────────────────

// Auth, role and the comms badge only. Projects and billing live in TanStack Query
// (useDashboardProjects, useDashboardBilling): call those where the data is shown.
function useDashboardState() {
    const auth = useAuthAndUser();
    // Unread messages in the active mode (support + client↔seller), kept live by the shared
    // socket (UserSocketProvider). Staff don't use these endpoints.
    const user = auth.currentUser;
    const mode = auth.activeRole === 'seller' ? 'seller' : 'client';
    const unreadComms = useChatUnread(mode, { enabled: Boolean(user && !user.is_staff) });
    return { ...auth, userLoading: auth.loading, hasUnreadComms: unreadComms > 0, unreadComms };
}
