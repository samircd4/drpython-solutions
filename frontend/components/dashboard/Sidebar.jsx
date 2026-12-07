'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    ArrowLeftRight,
    BookOpen,
    Box,
    Briefcase,
    CreditCard,
    FolderKanban,
    LogOut,
    MessageSquare,
    Settings,
    Store,
    UserRound,
    Zap,
} from 'lucide-react';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
    useSidebar,
} from '@/components/ui/sidebar';

/** Nav items for one role. One list drives the sidebar and the top bar search. */
export function dashboardNav({ isSellerMode, hasUnreadComms = false, billingDot = false }) {
    const items = isSellerMode
        ? [
              { id: 'projects', label: 'Active orders', icon: Briefcase },
              { id: 'services', label: 'My services', icon: Store },
              { id: 'portfolio', label: 'My portfolio', icon: FolderKanban },
              { id: 'blog', label: 'My articles', icon: BookOpen },
              { id: 'profile', label: 'Public profile', icon: UserRound },
              { id: 'comms', label: 'Messages', icon: MessageSquare, dot: hasUnreadComms },
              { id: 'billing', label: 'Seller invoices', icon: CreditCard, dot: billingDot },
              { id: 'vault', label: 'Deliverables vault', icon: Box },
              { id: 'settings', label: 'Seller settings', icon: Settings },
          ]
        : [
              { id: 'projects', label: 'Projects', icon: Zap },
              { id: 'vault', label: 'Secure vault', icon: Box },
              { id: 'comms', label: 'Messages', icon: MessageSquare, dot: hasUnreadComms },
              { id: 'billing', label: 'Billing', icon: CreditCard, dot: billingDot },
              { id: 'settings', label: 'Settings', icon: Settings },
          ];
    return items.map((item) => ({ ...item, href: `/dashboard/${item.id}` }));
}

export default function DashboardSidebar({
    isSellerMode,
    currentUser,
    onSwitchRole,
    handleLogout,
    pendingInvoiceCount = 0,
    pendingProposalCount = 0,
    hasUnreadComms = false,
}) {
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const { isMobile, setOpenMobile } = useSidebar();
    const [switching, setSwitching] = useState(false);

    const pathTab = pathname?.startsWith('/dashboard/') ? pathname.split('/')[2] : null;
    const currentTab = searchParams?.get('tab') || pathTab || 'projects';
    const items = dashboardNav({
        isSellerMode,
        hasUnreadComms,
        billingDot: pendingProposalCount > 0 || pendingInvoiceCount > 0,
    });

    const closeOnMobile = () => {
        if (isMobile) setOpenMobile(false);
    };

    const switchRole = async () => {
        if (!onSwitchRole || switching) return;
        setSwitching(true);
        try {
            await onSwitchRole(isSellerMode ? 'buyer' : 'seller');
        } catch {
            // useAuthAndUser logs the error and keeps the current role.
        } finally {
            setSwitching(false);
        }
    };

    const roleStatus =
        currentUser?.user_role === 'both' ? 'Buyer + seller' : isSellerMode ? 'Seller' : 'Buyer';

    return (
        <Sidebar collapsible="icon">
            <SidebarContent>
                <SidebarGroup>
                    <SidebarGroupLabel>{isSellerMode ? 'Seller mode' : 'Buyer mode'}</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    onClick={switchRole}
                                    disabled={switching || !onSwitchRole}
                                    tooltip={isSellerMode ? 'Switch to buyer mode' : 'Switch to seller mode'}
                                    className="cursor-pointer"
                                >
                                    <ArrowLeftRight />
                                    <span>{isSellerMode ? 'Switch to buyer' : 'Switch to seller'}</span>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>

                <SidebarGroup>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {items.map(({ id, href, label, icon: Icon, dot }) => (
                                <SidebarMenuItem key={id}>
                                    <SidebarMenuButton asChild isActive={currentTab === id} tooltip={label}>
                                        <Link href={href} onClick={closeOnMobile}>
                                            <Icon />
                                            <span>{label}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                    {dot && (
                                        <SidebarMenuBadge aria-label="New activity">
                                            <span aria-hidden className="size-2 rounded-full bg-destructive" />
                                        </SidebarMenuBadge>
                                    )}
                                </SidebarMenuItem>
                            ))}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>

            <SidebarFooter>
                <p className="px-2 text-xs text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden">
                    Account: {roleStatus}
                </p>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Back to website">
                            <Link href="/">
                                <ArrowLeft />
                                <span>Back to website</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                        <SidebarMenuButton onClick={handleLogout} tooltip="Log out" className="cursor-pointer">
                            <LogOut />
                            <span>Log out</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    );
}
