import React from 'react';
import useDashboard from '@/hooks/useDashboard';
import MessagesTab from '@/components/chat/messages/MessagesTab';
import Settings from './Settings';
import BillingTab from './BillingTab';
import ProjectsTab from './ProjectsTab';
import VaultTab from './VaultTab';
// Seller-specific tabs
import SellerProjectsTab from './SellerProjectsTab';
import SellerServicesTab from './SellerServicesTab';
import SellerPortfolioTab from './SellerPortfolioTab';
import SellerBlogTab from './SellerBlogTab';
import SellerProfileTab from './SellerProfileTab';

export default function DashboardTabPanels(props) {
    // Same role the shell uses (useAuthAndUser), so tabs and theme never disagree.
    const { activeRole } = useDashboard();
    const isSellerMode = activeRole === 'seller';

    return (
        <>

            {/* ── Projects / Active Orders ── */}
            {props.activeTab === 'projects' && (
                isSellerMode
                    ? <SellerProjectsTab key="seller-projects" />
                    : (
                        <ProjectsTab key="buyer-projects" />
                    )
            )}

            {/* ── Seller: My Services ── */}
            {props.activeTab === 'services' && isSellerMode && (
                <SellerServicesTab key="seller-services" />
            )}

            {/* ── Seller: My Portfolio ── */}
            {props.activeTab === 'portfolio' && isSellerMode && (
                <SellerPortfolioTab key="seller-portfolio" />
            )}

            {/* ── Seller: My Blog Articles ── */}
            {props.activeTab === 'blog' && isSellerMode && (
                <SellerBlogTab key="seller-blog" />
            )}

            {/* ── Seller: Public profile ── */}
            {props.activeTab === 'profile' && isSellerMode && (
                <SellerProfileTab key="seller-profile" />
            )}

            {/* ── Vault ── */}
            {props.activeTab === 'vault' && (
                <VaultTab key="vault" />
            )}

            {/* ── Communications ── */}
            {props.activeTab === 'comms' && (
                <MessagesTab key={`comms-${activeRole}`} isSellerMode={isSellerMode} />
            )}

            {/* ── Billing ── */}
            {props.activeTab === 'billing' && (
                <BillingTab key="billing" />
            )}

            {/* ── Settings ── */}
            {props.activeTab === 'settings' && (
                <Settings
                    key="settings"
                    currentUser={props.currentUser}
                    settingsView={props.settingsView}
                    setSettingsView={props.setSettingsView}
                    onUserChange={props.setCurrentUser}
                />
            )}
        </>
    );
}
