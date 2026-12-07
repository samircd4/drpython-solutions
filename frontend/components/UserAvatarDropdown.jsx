'use client';

import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import {
    ArrowLeftRight,
    Briefcase,
    LayoutDashboard,
    Loader2,
    LogOut,
    Settings,
    Store,
    UserCheck,
} from 'lucide-react';
import { api, getFullAvatarUrl } from '@/lib/api';
import { setStoredActiveRole } from '@/lib/active-role';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function roleLabel(user, activeRole) {
    if (user.is_staff) return 'Admin';
    if (user.is_both || user.user_role === 'both') return `Buyer + seller · ${activeRole === 'seller' ? 'seller' : 'buyer'} mode`;
    if (user.is_seller) return 'Seller';
    if (user.is_buyer) return 'Buyer';
    return 'Member';
}

// Role changes reload the page, so every area (public, dashboard) picks up the new mode and theme.
async function runRoleAction({ kind, nextRole }) {
    if (kind === 'switch') {
        const res = await api.switchRole(nextRole);
        setStoredActiveRole(res?.user?.active_role || nextRole);
    } else if (kind === 'become-seller') {
        await api.becomeSeller();
    } else {
        await api.becomeBuyer();
    }
}

/**
 * The account menu in the public navbar and the client/seller top bar.
 * `contentClassName` themes the menu, which portals into <body> (the public navbar passes `theme-teal`).
 */
export default function UserAvatarDropdown({ currentUser, userDisplayName, userInitials, handleLogout, contentClassName }) {
    const roleAction = useMutation({
        mutationFn: runRoleAction,
        onSuccess: () => window.location.reload(),
    });

    if (!currentUser) return null;

    const isStaff = currentUser.is_staff;
    const isBoth = currentUser.is_both || currentUser.user_role === 'both';
    const activeRole = currentUser.active_role || 'buyer';
    const nextRole = activeRole === 'seller' ? 'buyer' : 'seller';
    const pending = roleAction.isPending;

    // Keep the menu open while the request runs, so the spinner and any error stay visible.
    const run = (action) => (event) => {
        event.preventDefault();
        if (!pending) roleAction.mutate(action);
    };
    const icon = (kind, Icon) =>
        pending && roleAction.variables?.kind === kind ? (
            <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
            <Icon aria-hidden="true" />
        );

    const dashboardLabel = isStaff ? 'Admin dashboard' : activeRole === 'seller' ? 'Seller dashboard' : 'Buyer dashboard';

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-11 cursor-pointer rounded-full" aria-label={`Account menu for ${userDisplayName}`}>
                    <Avatar className="size-9">
                        {currentUser.avatar && <AvatarImage src={getFullAvatarUrl(currentUser.avatar)} alt="" className="object-cover" />}
                        <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{userInitials}</AvatarFallback>
                    </Avatar>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={cn('w-64', contentClassName)}>
                <DropdownMenuLabel className="grid gap-1.5">
                    <span className="truncate">{userDisplayName}</span>
                    <Badge variant="secondary" className="w-fit font-normal">
                        {roleLabel(currentUser, activeRole)}
                    </Badge>
                </DropdownMenuLabel>

                {!isStaff && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                            {isBoth ? (
                                <DropdownMenuItem disabled={pending} onSelect={run({ kind: 'switch', nextRole })}>
                                    {icon('switch', ArrowLeftRight)}
                                    Switch to {nextRole} mode
                                </DropdownMenuItem>
                            ) : (
                                <>
                                    {!currentUser.is_seller && (
                                        <DropdownMenuItem disabled={pending} onSelect={run({ kind: 'become-seller' })}>
                                            {icon('become-seller', Briefcase)}
                                            Become a seller
                                        </DropdownMenuItem>
                                    )}
                                    {!currentUser.is_buyer && (
                                        <DropdownMenuItem disabled={pending} onSelect={run({ kind: 'become-buyer' })}>
                                            {icon('become-buyer', UserCheck)}
                                            Activate buyer profile
                                        </DropdownMenuItem>
                                    )}
                                </>
                            )}
                        </DropdownMenuGroup>
                        {roleAction.isError && (
                            <p role="alert" className="px-2 pb-1.5 text-xs text-destructive">
                                {roleAction.error?.message || 'That didn’t work. Try again.'}
                            </p>
                        )}
                    </>
                )}

                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                    <DropdownMenuItem asChild>
                        <Link href={isStaff ? '/admin' : '/dashboard'} prefetch={false}>
                            <LayoutDashboard aria-hidden="true" />
                            {dashboardLabel}
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href={isStaff ? '/admin/settings' : '/dashboard/settings'} prefetch={false}>
                            <Settings aria-hidden="true" />
                            Settings
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/services" prefetch={false}>
                            <Store aria-hidden="true" />
                            Marketplace
                        </Link>
                    </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={handleLogout}>
                    <LogOut aria-hidden="true" />
                    Sign out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
