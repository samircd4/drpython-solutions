'use client';

import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

/**
 * Dashboard frame: the full-width `header` on top, then the `sidebar` and the
 * page side by side. The sidebar starts at --header-height (components/ui/sidebar.jsx),
 * so it never covers the header on desktop or mobile.
 */
export default function AppShell({ header, sidebar, children, className, after }) {
    return (
        <SidebarProvider className={cn('flex-col bg-background text-foreground', className)}>
            {header}
            <div className="flex flex-1">
                {sidebar}
                <SidebarInset className="min-w-0">{children}</SidebarInset>
            </div>
            {after}
        </SidebarProvider>
    );
}
