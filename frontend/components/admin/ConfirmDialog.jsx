'use client';

import { Loader2 } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';

/**
 * Confirmation for destructive actions (replaces confirm() and the old ConfirmDangerModal).
 * The dialog stays open while `pending`; close it from the mutation's onSuccess.
 */
export default function ConfirmDialog({
    open,
    onOpenChange,
    title,
    description,
    confirmLabel = 'Delete',
    cancelLabel = 'Cancel', // say what is kept when the action is itself a cancel ("Keep project")
    pending = false,
    destructive = true,
    onConfirm,
}) {
    return (
        <AlertDialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
                    <AlertDialogAction
                        className={buttonVariants({ variant: destructive ? 'destructive' : 'default' })}
                        disabled={pending}
                        onClick={(e) => {
                            e.preventDefault(); // keep open until the mutation settles
                            onConfirm();
                        }}
                    >
                        {pending && <Loader2 className="animate-spin" />}
                        {confirmLabel}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
