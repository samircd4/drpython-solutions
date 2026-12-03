'use client';

import Image from 'next/image';
import Link from 'next/link';
import { SidebarTrigger } from '@/components/ui/sidebar';

/**
 * Full-width sticky top bar shared by the admin and seller/client dashboards.
 * Logo first, then the sidebar toggle. It sits above the sidebar (see AppShell), so the logo, menu button and search
 * stay visible whether the sidebar is expanded, collapsed or open as a drawer.
 */
export default function SiteHeader({ homeHref, areaLabel, search, actions }) {
    return (
        <header className="sticky top-0 z-50 flex h-(--header-height) w-full shrink-0 items-center gap-2 border-b border-border bg-background px-2 sm:px-4">
            <Link
                href={homeHref}
                className="flex shrink-0 cursor-pointer items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-47"
                aria-label={`Dr.Python ${areaLabel} home`}
            >
                <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                    <Image src="/images/logo/logo.png" alt="" fill sizes="32px" preload className="object-contain p-1" />
                </span>
                <span className="hidden leading-tight sm:grid">
                    <span className="text-sm font-semibold text-foreground">Dr.Python</span>
                    <span className="text-xs text-primary">{areaLabel}</span>
                </span>
            </Link>
            <SidebarTrigger className="size-9 shrink-0 cursor-pointer" />
            <div className="flex min-w-0 flex-1">{search}</div>
            <div className="flex shrink-0 items-center gap-1">{actions}</div>
        </header>
    );
}
