'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import AppSidebar from '@/components/admin/AppSidebar';
import AdminTopbar from '@/components/admin/AdminTopbar';
import AppShell from '@/components/shell/AppShell';
import { useAdminSession } from '@/hooks/useAdminSession';
import { useAdminUnread } from '@/hooks/useAdminUnread';

const PUBLIC_ADMIN_ROUTES = new Set(['/admin/login', '/admin/register']);

function ShellSkeleton() {
    return (
        <div className="theme-admin flex min-h-svh flex-col bg-background" aria-busy="true" aria-label="Loading admin">
            <div className="flex h-(--header-height) items-center gap-2 border-b border-border px-2 sm:px-4">
                <Skeleton className="size-9" />
                <Skeleton className="size-8" />
                <Skeleton className="h-9 min-w-0 flex-1 md:max-w-sm" />
                <Skeleton className="ml-auto size-9 rounded-full" />
            </div>
            <div className="flex flex-1">
                <div className="hidden w-64 shrink-0 space-y-2 border-r border-border bg-sidebar p-3 lg:block">
                    {Array.from({ length: 10 }, (_, i) => (
                        <Skeleton key={i} className="h-8 w-full" />
                    ))}
                </div>
                <div className="grid flex-1 content-start gap-4 p-4 md:grid-cols-4 md:p-6">
                    {Array.from({ length: 4 }, (_, i) => (
                        <Skeleton key={i} className="h-24" />
                    ))}
                </div>
            </div>
        </div>
    );
}

function AdminShell({ children }) {
    const { user, isLoading, logout } = useAdminSession();
    const unread = useAdminUnread({ enabled: Boolean(user) });

    // Dialogs, sheets, menus and toasts portal into <body>, outside this tree: give them the admin theme.
    useEffect(() => {
        document.body.classList.add('theme-admin');
        return () => document.body.classList.remove('theme-admin');
    }, []);

    if (isLoading) return <ShellSkeleton />;

    return (
        <AppShell
            className="theme-admin"
            header={<AdminTopbar user={user} unread={unread} onLogout={logout} />}
            sidebar={<AppSidebar unread={unread} onLogout={logout} />}
            after={<Toaster position="bottom-right" richColors closeButton />}
        >
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">{children}</div>
        </AppShell>
    );
}

export default function AdminLayoutClient({ children }) {
    const pathname = usePathname();
    if (PUBLIC_ADMIN_ROUTES.has(pathname)) return children;
    return <AdminShell>{children}</AdminShell>;
}
