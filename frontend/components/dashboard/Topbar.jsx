'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MessageSquare } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import NotificationsMenu from '@/components/dashboard/NotificationsMenu';
import UserAvatarDropdown from '@/components/UserAvatarDropdown';
import SearchCommand from '@/components/shell/SearchCommand';
import SiteHeader from '@/components/shell/SiteHeader';

function displayName(user) {
    if (!user) return '';
    const full = [user.first_name, user.last_name].filter(Boolean).join(' ');
    return full || user.username || 'User';
}

function initials(user) {
    const name = displayName(user);
    const parts = name.split(/\s+/).filter(Boolean);
    const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
    return (letters || 'U').toUpperCase();
}

/** The seller/client site header: logo, sidebar toggle, page search, messages, notifications, account. */
export default function DashboardTopbar({ currentUser, isSellerMode, navItems }) {
    const router = useRouter();
    const pathname = usePathname();
    const onComms = pathname?.startsWith('/dashboard/comms');

    const handleLogout = async () => {
        await api.logout();
        router.push('/');
    };

    return (
        <SiteHeader
            homeHref="/dashboard/projects"
            areaLabel={isSellerMode ? 'Seller' : 'Client'}
            search={
                <SearchCommand
                    items={navItems}
                    label="Search…"
                    description="Jump to a dashboard page"
                    className="w-full md:max-w-sm"
                />
            }
            actions={
                <>
                    <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="relative hidden size-9 sm:inline-flex"
                        aria-label="Messages"
                    >
                        <Link href="/dashboard/comms" aria-current={onComms ? 'page' : undefined}>
                            <MessageSquare />
                            {onComms && (
                                <span aria-hidden className="absolute top-2 right-2 size-1.5 rounded-full bg-primary" />
                            )}
                        </Link>
                    </Button>
                    <NotificationsMenu role={isSellerMode ? 'seller' : 'buyer'} />
                    {currentUser && (
                        <UserAvatarDropdown
                            currentUser={currentUser}
                            userDisplayName={displayName(currentUser)}
                            userInitials={initials(currentUser)}
                            handleLogout={handleLogout}
                            router={router}
                        />
                    )}
                </>
            }
        />
    );
}
