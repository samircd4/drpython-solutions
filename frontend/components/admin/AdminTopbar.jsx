'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, LogOut, MessageSquare, Search, Settings, Star, Store, Zap } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    CommandDialog,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { ADMIN_NAV } from '@/components/admin/AppSidebar';

export function displayName(user) {
    if (!user) return '';
    const full = [user.first_name, user.last_name].filter(Boolean).join(' ');
    return full || user.username || user.email || '';
}

function initials(user) {
    const name = displayName(user);
    const parts = name.split(/\s+/).filter(Boolean);
    const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
    return (letters || 'AD').toUpperCase();
}

function CommandPalette() {
    const router = useRouter();
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                setOpen((o) => !o);
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    function go(href) {
        setOpen(false);
        router.push(href);
    }

    return (
        <>
            <Button
                variant="outline"
                className="h-9 w-9 justify-start gap-2 px-0 text-muted-foreground sm:w-64 sm:px-3"
                onClick={() => setOpen(true)}
                aria-label="Go to page (Ctrl+K)"
            >
                <Search className="mx-auto sm:mx-0" />
                <span className="hidden sm:inline">Go to page…</span>
                <kbd className="ml-auto hidden rounded border border-border bg-muted px-1.5 font-mono text-xs sm:inline">
                    Ctrl K
                </kbd>
            </Button>
            <CommandDialog open={open} onOpenChange={setOpen} title="Go to page" description="Jump to an admin page">
                <CommandInput placeholder="Type a page name…" />
                <CommandList>
                    <CommandEmpty>No page found.</CommandEmpty>
                    <CommandGroup heading="Pages">
                        {ADMIN_NAV.map(({ href, label, icon: Icon }) => (
                            <CommandItem key={href} value={label} onSelect={() => go(href)}>
                                <Icon />
                                {label}
                            </CommandItem>
                        ))}
                    </CommandGroup>
                </CommandList>
            </CommandDialog>
        </>
    );
}

function NotificationsMenu({ unread }) {
    const items = [
        { key: 'leads', href: '/admin/leads', icon: Zap, label: (n) => `${n} new lead${n === 1 ? '' : 's'}` },
        { key: 'reviews', href: '/admin/reviews', icon: Star, label: (n) => `${n} new review${n === 1 ? '' : 's'}` },
        {
            key: 'messages',
            href: '/admin/communications',
            icon: MessageSquare,
            label: (n) => `${n} unread message${n === 1 ? '' : 's'}`,
        },
    ].filter((i) => (unread?.[i.key] ?? 0) > 0);
    const total = unread?.total ?? 0;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="relative size-9"
                    aria-label={total ? `Notifications, ${total} new` : 'Notifications'}
                >
                    <Bell />
                    {total > 0 && (
                        <span aria-hidden className="absolute top-2 right-2 size-2 rounded-full bg-destructive" />
                    )}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {items.length === 0 ? (
                    <p className="px-2 py-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
                ) : (
                    items.map(({ key, href, icon: Icon, label }) => (
                        <DropdownMenuItem key={key} asChild>
                            <Link href={href}>
                                <Icon />
                                {label(unread[key])}
                            </Link>
                        </DropdownMenuItem>
                    ))
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function AccountMenu({ user, onLogout }) {
    const name = displayName(user);
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-9 gap-2 px-1.5" aria-label="Account menu">
                    <Avatar className="size-7">
                        {user?.avatar && <AvatarImage src={getFullAvatarUrl(user.avatar)} alt="" />}
                        <AvatarFallback className="text-xs">{initials(user)}</AvatarFallback>
                    </Avatar>
                    <span className="hidden max-w-40 truncate text-sm md:inline">{name}</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="grid gap-1">
                    <span className="truncate">{name}</span>
                    <Badge variant="secondary" className="w-fit">Admin</Badge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                    <Link href="/admin/settings">
                        <Settings />
                        Settings
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href="/services">
                        <Store />
                        Marketplace
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={onLogout}>
                    <LogOut />
                    Log out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export default function AdminTopbar({ user, unread, onLogout }) {
    return (
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-4 md:px-6">
            <SidebarTrigger className="-ml-1 size-9" />
            <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
            <CommandPalette />
            <div className="ml-auto flex items-center gap-1">
                <NotificationsMenu unread={unread} />
                <AccountMenu user={user} onLogout={onLogout} />
            </div>
        </header>
    );
}
