'use client';

import { useState } from 'react';
import { Laptop, Loader2, LogOut, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { useActiveSessions, useRevokeAllSessions, useRevokeSession } from '@/hooks/useAccount';
import { describeUserAgent } from '@/lib/schemas/account';

function formatDate(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Where the user is signed in, with sign-out per device or everywhere else. */
export default function SessionsCard() {
    const { data: sessions = [], isPending, isError, refetch, isFetching } = useActiveSessions();
    const revoke = useRevokeSession();
    const revokeAll = useRevokeAllSessions();
    const [confirmAll, setConfirmAll] = useState(false);
    const others = sessions.filter((s) => !s.is_current);

    function signOut(id) {
        revoke.mutate(id, {
            onSuccess: () => toast.success('Signed out of that device'),
            onError: () => toast.error('Could not sign out of that device. Please try again.'),
        });
    }

    function signOutAll() {
        revokeAll.mutate(undefined, {
            onSuccess: () => {
                setConfirmAll(false);
                toast.success('Signed out of every other device');
            },
            onError: () => toast.error('Could not sign out the other devices. Please try again.'),
        });
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>Where you’re signed in</CardTitle>
                    {others.length > 0 && (
                        <Button variant="outline" size="sm" onClick={() => setConfirmAll(true)}>
                            <LogOut />
                            Sign out everywhere else
                        </Button>
                    )}
                </div>
                <CardDescription>Sign out of any device you don’t recognise.</CardDescription>
            </CardHeader>
            <CardContent>
                {isPending ? (
                    <div className="space-y-2" aria-label="Loading sessions">
                        <Skeleton className="h-14 w-full" />
                        <Skeleton className="h-14 w-full" />
                    </div>
                ) : isError ? (
                    <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                        Couldn’t load your sessions.
                        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
                            Try again
                        </Button>
                    </div>
                ) : sessions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No active sessions.</p>
                ) : (
                    <ul className="divide-y divide-border rounded-lg border">
                        {sessions.map((session) => {
                            const ua = describeUserAgent(session.user_agent);
                            const Icon = ua.mobile ? Smartphone : Laptop;
                            const pending = revoke.isPending && revoke.variables === session.id;
                            return (
                                <li key={session.id} className="flex items-center gap-3 p-3">
                                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                                        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-medium text-foreground">
                                                {ua.browser} on {ua.os}
                                            </span>
                                            {session.is_current && <Badge variant="secondary">This device</Badge>}
                                        </div>
                                        <p className="break-words text-xs text-muted-foreground">
                                            {[session.ip_address, `signed in ${formatDate(session.created_at)}`].filter(Boolean).join(' · ')}
                                        </p>
                                    </div>
                                    {!session.is_current && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            disabled={pending}
                                            onClick={() => signOut(session.id)}
                                            aria-label={`Sign out ${ua.browser} on ${ua.os}`}
                                        >
                                            {pending && <Loader2 className="animate-spin" />}
                                            Sign out
                                        </Button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </CardContent>
            <ConfirmDialog
                open={confirmAll}
                onOpenChange={setConfirmAll}
                title="Sign out everywhere else?"
                description={`This signs you out on ${others.length} other ${others.length === 1 ? 'device' : 'devices'}. You stay signed in here.`}
                confirmLabel="Sign out"
                pending={revokeAll.isPending}
                onConfirm={signOutAll}
            />
        </Card>
    );
}
