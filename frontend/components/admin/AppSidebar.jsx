'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    ArrowLeft,
    Briefcase,
    DollarSign,
    FileEdit,
    Layers,
    LayoutDashboard,
    LogOut,
    MessageSquare,
    Settings,
    Star,
    Store,
    Users,
    Zap,
} from 'lucide-react';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
    useSidebar,
} from '@/components/ui/sidebar';

// One list drives the sidebar and the ⌘K command palette.
export const ADMIN_NAV = [
    { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/admin/services', label: 'Services', icon: Layers },
    { href: '/admin/leads', label: 'Leads', icon: Zap, unread: 'leads' },
    { href: '/admin/projects', label: 'Projects', icon: Briefcase },
    { href: '/admin/clients', label: 'Clients', icon: Users },
    { href: '/admin/sellers', label: 'Sellers', icon: Store },
    { href: '/admin/billing', label: 'Billing', icon: DollarSign },
    { href: '/admin/cms', label: 'Content (CMS)', icon: FileEdit },
    { href: '/admin/reviews', label: 'Reviews', icon: Star, unread: 'reviews' },
    { href: '/admin/communications', label: 'Messages', icon: MessageSquare, unread: 'messages' },
    { href: '/admin/settings', label: 'Settings', icon: Settings },
];

export function isNavActive(pathname, href) {
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppSidebar({ unread, onLogout }) {
    const pathname = usePathname();
    const { isMobile, setOpenMobile } = useSidebar();
    const closeOnMobile = () => {
        if (isMobile) setOpenMobile(false);
    };

    return (
        <Sidebar collapsible="icon">
            <SidebarContent>
                <SidebarGroup>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {ADMIN_NAV.map(({ href, label, icon: Icon, unread: unreadKey }) => {
                                const count = unreadKey ? unread?.[unreadKey] ?? 0 : 0;
                                return (
                                    <SidebarMenuItem key={href}>
                                        <SidebarMenuButton asChild isActive={isNavActive(pathname, href)} tooltip={label}>
                                            <Link href={href} onClick={closeOnMobile}>
                                                <Icon />
                                                <span>{label}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                        {count > 0 && (
                                            <SidebarMenuBadge className="gap-1" aria-label={`${count} new`}>
                                                <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
                                                {count > 99 ? '99+' : count}
                                            </SidebarMenuBadge>
                                        )}
                                    </SidebarMenuItem>
                                );
                            })}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>

            <SidebarFooter>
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
                        <SidebarMenuButton onClick={onLogout} tooltip="Log out">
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
