import Link from 'next/link';
import { CheckCircle2, MessageSquare, Pencil, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { isOpen } from '@/lib/project-meta';

/**
 * Messages, plus the lifecycle actions the viewer may take on an open project: staff edit, complete
 * and cancel; the assigned seller delivers and cancels; the buyer cancels.
 */
export default function ActionsCard({ project, viewer, onComplete, onCancel }) {
    const status = project.status;
    const open = isOpen(project);
    // Staff complete any open project; the seller delivers active work (the client accepts it).
    const canComplete = viewer === 'staff' ? open : viewer === 'seller' && status === 'active';
    // A seller answers an order that needs approval with Approve / Decline; a client can't cancel a
    // delivery (they accept it) or an order that is paid and waiting (they ask support).
    const canCancel =
        open &&
        status !== 'delivered' &&
        !(viewer === 'seller' && status === 'needs_approval') &&
        !(viewer === 'client' && status === 'needs_approval' && Number(project.paid_amount) > 0);
    return (
        <Card className="gap-0 py-4">
            <CardContent className="flex flex-col gap-2 px-4">
                <Button asChild>
                    <Link href="/dashboard/comms">
                        <MessageSquare />
                        Messages
                    </Link>
                </Button>
                {viewer === 'staff' && (
                    <Button asChild variant="outline">
                        <Link href={`/admin/projects/${project.id}`}>
                            <Pencil />
                            Edit in admin
                        </Link>
                    </Button>
                )}
                {canComplete && (
                    <Button variant="outline" onClick={onComplete}>
                        <CheckCircle2 />
                        {viewer === 'seller' ? 'Deliver project' : 'Mark complete'}
                    </Button>
                )}
                {canCancel && (
                    <Button variant="ghost" className="text-destructive hover:text-destructive dark:text-red-400" onClick={onCancel}>
                        <XCircle />
                        Cancel project
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
