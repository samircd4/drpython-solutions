'use client';

// TODO: Remove before production launch.
// 1-click demo sign-in for the staging/showcase period. To turn it off, set
// NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false and rebuild the frontend (and ENABLE_DEMO_LOGIN=false on the
// backend). To delete it: remove this file, its import and the <DemoLogin /> line in LoginForm.jsx,
// and api.demoLogin in lib/api.js.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { Briefcase, Loader2, ShieldCheck, Store } from 'lucide-react';
import { api } from '@/lib/api';
import { setStoredActiveRole } from '@/lib/active-role';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const ROLES = [
    { role: 'admin', label: 'Login as Admin', hint: 'Read-only', icon: ShieldCheck, to: '/admin' },
    { role: 'client', label: 'Login as Client', hint: 'Projects & invoices', icon: Briefcase, to: '/dashboard', activeRole: 'buyer' },
    { role: 'seller', label: 'Login as Seller', hint: 'Services & orders', icon: Store, to: '/dashboard', activeRole: 'seller' },
];

/** True when NEXT_PUBLIC_ENABLE_DEMO_LOGIN is true/True/1/yes (inlined at build time). */
export function demoLoginEnabled(value = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN) {
    return ['true', '1', 'yes'].includes(String(value ?? '').trim().toLowerCase());
}

/** Renders nothing unless demo login is enabled at build time. */
export default function DemoLogin() {
    if (!demoLoginEnabled()) return null;
    return <DemoLoginCard />;
}

function DemoLoginCard() {
    const router = useRouter();
    const [pending, setPending] = useState(null);

    const signIn = useMutation({
        mutationFn: (entry) => api.demoLogin(entry.role),
        onMutate: (entry) => setPending(entry.role),
        onSuccess: (_res, entry) => {
            if (entry.activeRole) setStoredActiveRole(entry.activeRole);
            router.push(entry.to);
        },
        onError: () => setPending(null),
    });

    return (
        <Card className="mt-8 gap-4 border-dashed py-5" aria-labelledby="demo-access-title">
            <CardHeader className="px-5">
                <div className="flex items-center justify-between gap-3">
                    <CardTitle id="demo-access-title" className="text-base">
                        Quick Demo Access
                    </CardTitle>
                    <Badge variant="outline">Staging only</Badge>
                </div>
                <CardDescription>
                    Explore with sample data. It resets every hour, and payments are disabled.
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 px-5">
                {signIn.isError ? (
                    <Alert variant="destructive">
                        <AlertDescription>{signIn.error?.message || 'Demo sign-in is not available right now.'}</AlertDescription>
                    </Alert>
                ) : null}
                {ROLES.map((entry) => {
                    const Icon = entry.icon;
                    const busy = pending === entry.role;
                    return (
                        <Button
                            key={entry.role}
                            type="button"
                            variant="outline"
                            className="h-12 cursor-pointer justify-start gap-3"
                            disabled={pending !== null}
                            onClick={() => signIn.mutate(entry)}
                        >
                            {busy ? (
                                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <Icon className="size-4 text-brand-ink" aria-hidden="true" />
                            )}
                            <span className="font-medium">{entry.label}</span>
                            <span className="ml-auto text-xs text-muted-foreground">{entry.hint}</span>
                        </Button>
                    );
                })}
            </CardContent>
        </Card>
    );
}
