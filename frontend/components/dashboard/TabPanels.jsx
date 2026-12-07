import React from 'react';
import { AnimatePresence } from 'framer-motion';
import useDashboard from '@/hooks/useDashboard';
import Communications from './Communications';
import Settings from './Settings';
import BillingTab from './BillingTab';
import ProjectsTab from './ProjectsTab';
import VaultTab from './VaultTab';
// Seller-specific tabs
import SellerProjectsTab from './SellerProjectsTab';
import SellerServicesTab from './SellerServicesTab';
import SellerPortfolioTab from './SellerPortfolioTab';
import SellerBlogTab from './SellerBlogTab';

export default function DashboardTabPanels(props) {
    // Same role the shell uses (useAuthAndUser), so tabs and theme never disagree.
    const { activeRole } = useDashboard();
    const isSellerMode = activeRole === 'seller';


    return (
        <AnimatePresence mode="wait">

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
                <SellerPortfolioTab key="seller-portfolio" currentUser={props.currentUser} />
            )}

            {/* ── Seller: My Blog Articles ── */}
            {props.activeTab === 'blog' && isSellerMode && (
                <SellerBlogTab key="seller-blog" currentUser={props.currentUser} />
            )}

            {/* ── Vault ── */}
            {props.activeTab === 'vault' && (
                <VaultTab key="vault" />
            )}

            {/* ── Communications ── */}
            {props.activeTab === 'comms' && (
                <Communications key="comms" isSellerMode={isSellerMode} />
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
        </AnimatePresence>
    );
}
