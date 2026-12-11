'use client';

import React, { useEffect } from 'react';
import { notFound, useRouter, useParams } from 'next/navigation';
import useDashboard, { useDashboardData } from '@/hooks/useDashboard';
import { useCheckoutReturn } from '@/hooks/useDashboardBilling';
import DashboardTabPanels from '@/components/dashboard/TabPanels';
import BillingNotice from '@/components/dashboard/BillingNotice';
import SetPasswordNotice from '@/components/dashboard/SetPasswordNotice';
import DashboardLoadingState from '@/components/dashboard/DashboardLoadingState';
import { cn } from '@/lib/utils';

const VALID_TABS = ['projects', 'services', 'portfolio', 'blog', 'profile', 'vault', 'comms', 'billing', 'settings'];

export default function DashboardTabPage() {
    const { tab } = useParams() || {};
    const router = useRouter();

    // ── Always call hooks before any conditional return ──────────────────
    const { loading, currentUser, setCurrentUser, settingsView, setSettingsView } = useDashboard();
    const { invoices, refetchBilling } = useDashboardData();

    // Projects, vault and billing read their own data (useDashboardData); billing owns its dialogs.
    const [billingNotice] = useCheckoutReturn(invoices, refetchBilling);

    // Deep link: /dashboard/settings?view=security opens the password section.
    useEffect(() => {
        if (tab !== 'settings') return;
        const view = new URLSearchParams(window.location.search).get('view');
        if (view === 'security' || view === 'personal') setSettingsView(view);
    }, [tab, setSettingsView]);

    // ── Now it's safe to do conditional returns ───────────────────────────
    if (!VALID_TABS.includes(tab)) {
        return notFound();
    }

    if (loading || !currentUser) {
        return <DashboardLoadingState />;
    }

    // Messages fills exactly the visible screen under the header (dvh follows the mobile
    // toolbars and keyboard), notices included, so the page never scrolls and the chat's
    // header and composer stay in view. The calc takes off the shell's top padding (pt-3/pt-6).
    const fullHeight = tab === 'comms';

    return (
        <div
            className={cn(
                'flex flex-col',
                fullHeight
                    ? 'h-[calc(100dvh-var(--header-height)-0.75rem)] min-h-0 overflow-hidden lg:h-[calc(100dvh-var(--header-height)-1.5rem)]'
                    : 'flex-1',
            )}
        >
            <SetPasswordNotice
                currentUser={currentUser}
                onSetPassword={() => {
                    setSettingsView('security');
                    router.push('/dashboard/settings?view=security');
                }}
            />
            <BillingNotice billingNotice={billingNotice} onViewBilling={() => router.push('/dashboard/billing')} />

            <div className={cn('flex-grow px-3 pb-3 lg:px-6 lg:pb-6', fullHeight && 'flex min-h-0 flex-col')}>
                <DashboardTabPanels
                    activeTab={tab}
                    currentUser={currentUser}
                    setCurrentUser={setCurrentUser}
                    settingsView={settingsView}
                    setSettingsView={setSettingsView}
                />
            </div>
        </div>
    );
}
