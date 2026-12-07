'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, LayoutDashboard, LogOut, Menu, Settings, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useMe } from '@/hooks/useMe';
import { markSignedOut } from '@/lib/auth-hint';
import { api, getFullAvatarUrl } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import UserAvatarDropdown from './UserAvatarDropdown';
import { Skeleton } from '@/components/ui/skeleton';
import Wordmark from '@/components/site/Wordmark';

const navLinks = [
    { name: 'Services', href: '/services' },
    { name: 'Portfolio', href: '/portfolio' },
    { name: 'Sellers', href: '/sellers' },
    { name: 'Journal', href: '/blog' },
    { name: 'About', href: '/about' },
    { name: 'Contact', href: '/contact' },
];

function isActive(pathname, href) {
    return pathname === href || pathname?.startsWith(`${href}/`);
}

function displayName(user) {
    if (!user) return '';
    return user.first_name && user.last_name ? `${user.first_name} ${user.last_name}` : user.username;
}

function initials(user) {
    if (!user) return '';
    return user.first_name && user.last_name
        ? `${user.first_name[0]}${user.last_name[0]}`.toUpperCase()
        : (user.username || '').slice(0, 2).toUpperCase();
}

function Brand() {
    return (
        <Link
            href="/"
            prefetch={false}
            className="flex min-h-11 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            <span className="relative size-9">
                <Image src="/images/logo/logo.png" alt="" fill sizes="36px" priority className="object-contain" />
            </span>
            <Wordmark />
        </Link>
    );
}

export default function Navbar() {
    const pathname = usePathname();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { data: currentUser, isError: meFailed } = useMe();

    // A stored token that no longer works: drop the "signed in" hint so "Sign in" shows.
    useEffect(() => {
        if (meFailed) markSignedOut();
    }, [meFailed]);
    const [menuOpen, setMenuOpen] = useState(false);

    const handleLogout = async () => {
        await api.logout();
        queryClient.setQueryData(queryKeys.me, null);
        queryClient.clear();
        setMenuOpen(false);
        router.push('/');
    };

    const dashboardHref = currentUser?.is_staff ? '/admin' : '/dashboard';
    const settingsHref = currentUser?.is_staff ? '/admin/settings' : '/dashboard/settings';

    // Solid teal bar (.theme-teal), same palette as the footer and the home page bands.
    return (
        <header className="theme-teal fixed inset-x-0 top-0 z-[100] border-b border-border bg-background text-foreground">
            <nav aria-label="Main" className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
                <Brand />

                {/* Desktop */}
                <ul className="hidden items-center gap-1 lg:flex">
                    {navLinks.map((link) => {
                        const active = isActive(pathname, link.href);
                        return (
                            <li key={link.href}>
                                <Link
                                    href={link.href}
                                    prefetch={false}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'relative inline-flex min-h-11 items-center rounded-md px-3 text-[15px] font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                        active ? 'text-foreground' : 'text-muted-foreground',
                                    )}
                                >
                                    {link.name}
                                    {active ? (
                                        <span aria-hidden="true" className="absolute inset-x-3 bottom-1.5 h-0.5 rounded-full bg-primary" />
                                    ) : null}
                                </Link>
                            </li>
                        );
                    })}
                </ul>

                <div className="hidden items-center gap-2 lg:flex">
                    {currentUser ? (
                        <UserAvatarDropdown
                            currentUser={currentUser}
                            userDisplayName={displayName(currentUser)}
                            userInitials={initials(currentUser)}
                            handleLogout={handleLogout}
                            contentClassName="theme-teal"
                        />
                    ) : (
                        <>
                            {/* Shown instead of "Sign in" while a stored login loads (see lib/auth-hint.js). */}
                            <Skeleton aria-hidden="true" className="ml-1 hidden size-9 rounded-full signed-in:block" />
                            <div className="flex items-center gap-2 signed-in:hidden">
                                <Button asChild variant="ghost" className="h-10">
                                    <Link href="/admin/login" prefetch={false}>Sign in</Link>
                                </Button>
                                <Button asChild className="h-10 px-4">
                                    <Link href="/start-project" prefetch={false}>
                                        Start a project
                                        <ArrowRight aria-hidden="true" />
                                    </Link>
                                </Button>
                            </div>
                        </>
                    )}
                </div>

                {/* Mobile */}
                <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                    <SheetTrigger asChild>
                        <Button variant="outline" size="icon" className="size-11 lg:hidden" aria-label="Open menu">
                            <Menu className="size-5" />
                        </Button>
                    </SheetTrigger>
                    {/* Portalled outside the header, so it needs its own theme class. */}
                    <SheetContent side="right" className="theme-teal flex w-full flex-col gap-0 bg-background text-foreground sm:max-w-sm">
                        <SheetHeader className="border-b border-border">
                            <SheetTitle className="text-left">Menu</SheetTitle>
                            <SheetDescription className="sr-only">Site navigation</SheetDescription>
                        </SheetHeader>

                        <ul className="flex flex-col p-2">
                            {navLinks.map((link) => (
                                <li key={link.href}>
                                    <Link
                                        href={link.href}
                                        prefetch={false}
                                        onClick={() => setMenuOpen(false)}
                                        aria-current={isActive(pathname, link.href) ? 'page' : undefined}
                                        className="flex min-h-12 items-center rounded-md px-3 text-lg font-medium text-foreground hover:bg-muted aria-[current=page]:text-brand-ink"
                                    >
                                        {link.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>

                        <Separator />

                        <div className="mt-auto flex flex-col gap-2 p-4">
                            {currentUser ? (
                                <>
                                    <div className="mb-2 flex items-center gap-3">
                                        <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-accent text-sm font-semibold text-brand-ink">
                                            {currentUser.avatar ? (
                                                // eslint-disable-next-line @next/next/no-img-element -- avatar host is dynamic
                                                <img src={getFullAvatarUrl(currentUser.avatar)} alt="" width={40} height={40} className="size-10 object-cover" />
                                            ) : (
                                                initials(currentUser)
                                            )}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="truncate font-semibold">{displayName(currentUser)}</p>
                                            <p className="text-sm text-muted-foreground">{currentUser.is_staff ? 'Admin' : currentUser.active_role === 'seller' ? 'Seller' : 'Client'}</p>
                                        </div>
                                    </div>
                                    <Button asChild variant="outline" className="h-11 justify-start">
                                        <Link href="/services" prefetch={false} onClick={() => setMenuOpen(false)}>
                                            <Store aria-hidden="true" /> Marketplace
                                        </Link>
                                    </Button>
                                    <Button asChild variant="outline" className="h-11 justify-start">
                                        <Link href={settingsHref} prefetch={false} onClick={() => setMenuOpen(false)}>
                                            <Settings aria-hidden="true" /> Settings
                                        </Link>
                                    </Button>
                                    <Button asChild className="h-11 justify-start">
                                        <Link href={dashboardHref} prefetch={false} onClick={() => setMenuOpen(false)}>
                                            <LayoutDashboard aria-hidden="true" />
                                            {currentUser.is_staff ? 'Admin dashboard' : 'Dashboard'}
                                        </Link>
                                    </Button>
                                    <Button variant="ghost" className="h-11 justify-start text-destructive hover:text-destructive" onClick={handleLogout}>
                                        <LogOut aria-hidden="true" /> Sign out
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Skeleton aria-hidden="true" className="hidden h-12 w-full signed-in:block" />
                                    <Button asChild className="h-12 text-base signed-in:hidden">
                                        <Link href="/start-project" prefetch={false} onClick={() => setMenuOpen(false)}>
                                            Start a project
                                            <ArrowRight aria-hidden="true" />
                                        </Link>
                                    </Button>
                                    <Button asChild variant="outline" className="h-12 text-base signed-in:hidden">
                                        <Link href="/admin/login" prefetch={false} onClick={() => setMenuOpen(false)}>
                                            Sign in
                                        </Link>
                                    </Button>
                                </>
                            )}
                        </div>
                    </SheetContent>
                </Sheet>
            </nav>
        </header>
    );
}
