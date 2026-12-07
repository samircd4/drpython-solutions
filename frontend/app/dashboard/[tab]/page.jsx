'use client';

import React, { useEffect, useState } from 'react';
import { notFound, useRouter, useParams } from 'next/navigation';
import useDashboard, { useDashboardData } from '@/hooks/useDashboard';
import { projectStats, vaultFilesOf } from '@/hooks/useDashboardProjects';
import { openInvoicePrint, useCheckoutReturn, usePayInvoice, useRespondToProposal } from '@/hooks/useDashboardBilling';
import DashboardTabPanels from '@/components/dashboard/TabPanels';
import DashboardModals from '@/components/dashboard/Modals';
import BillingNotice from '@/components/dashboard/BillingNotice';
import SetPasswordNotice from '@/components/dashboard/SetPasswordNotice';
import DashboardLoadingState from '@/components/dashboard/DashboardLoadingState';

const VALID_TABS = ['projects', 'services', 'portfolio', 'blog', 'vault', 'comms', 'billing', 'settings'];

export default function DashboardTabPage() {
    const { tab } = useParams() || {};
    const router = useRouter();

    // ── Always call hooks before any conditional return ──────────────────
    const { loading, currentUser, setCurrentUser, settingsView, setSettingsView } = useDashboard();
    const { projects, invoices, proposals, billingLoading, billingError, refetchBilling } = useDashboardData();

    const [billingView, setBillingView] = useState('invoices');
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [selectedProposal, setSelectedProposal] = useState(null);
    const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);

    const [billingNotice, setBillingNotice] = useCheckoutReturn(invoices, refetchBilling);
    const payInvoice = usePayInvoice();
    const respond = useRespondToProposal();

    const handleProposalRespond = (projectId, proposalId, action) =>
        respond.mutate(
            { projectId, proposalId, action },
            {
                onSuccess: () => {
                    setSelectedProposal(null);
                    setShowDeclineConfirm(false);
                },
            },
        );
    const proposalActionInProgress = respond.isPending ? { proposalId: respond.variables?.proposalId, action: respond.variables?.action } : null;
    const proposalActionError = respond.error ? respond.error.message || 'Failed to respond to proposal' : null;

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

    const { totalInvestment, activeProjectsCount, deliverablesCount } = projectStats(projects);

    return (
        <>
            <SetPasswordNotice
                currentUser={currentUser}
                onSetPassword={() => {
                    setSettingsView('security');
                    router.push('/dashboard/settings?view=security');
                }}
            />
            <BillingNotice
                billingNotice={billingNotice}
                onViewBilling={() => {
                    router.push('/dashboard/billing');
                    setBillingView('invoices');
                }}
            />

            <div className="flex-grow px-3 lg:px-6 pb-3 lg:pb-6">
                <DashboardTabPanels
                    activeTab={tab}
                    filteredProjects={projects}
                    totalInvestment={totalInvestment}
                    activeProjectsCount={activeProjectsCount}
                    deliverablesCount={deliverablesCount}
                    searchQuery=""
                    vaultFiles={vaultFilesOf(projects)}
                    billingNotice={billingNotice}
                    billingView={billingView}
                    setBillingView={setBillingView}
                    clientInvoices={invoices}
                    clientProposals={proposals}
                    billingDocsLoading={billingLoading}
                    billingDocsError={billingError?.message || null}
                    onViewInvoice={setSelectedInvoice}
                    onPrintInvoice={openInvoicePrint}
                    onPayInvoice={(invoice) => payInvoice.mutate(invoice)}
                    onViewProposal={setSelectedProposal}
                    currentUser={currentUser}
                    setCurrentUser={setCurrentUser}
                    settingsView={settingsView}
                    setSettingsView={setSettingsView}
                />
            </div>

            <DashboardModals
                selectedInvoice={selectedInvoice}
                setSelectedInvoice={setSelectedInvoice}
                selectedProposal={selectedProposal}
                setSelectedProposal={setSelectedProposal}
                handleProposalRespond={handleProposalRespond}
                proposalActionInProgress={proposalActionInProgress}
                proposalActionError={proposalActionError}
                showDeclineConfirm={showDeclineConfirm}
                setShowDeclineConfirm={setShowDeclineConfirm}
                onPayInvoice={(invoice) => payInvoice.mutate(invoice)}
                onPrintInvoice={openInvoicePrint}
            />
        </>
    );
}
