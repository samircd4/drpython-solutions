import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import RowActions from '@/components/admin/RowActions';

// Radix menus call these; jsdom doesn't implement them.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

// Our admin dialogs are opened from state with no Trigger; focus must still go back to the opener.
function StateDialog() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>Replace</button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogTitle>Replace the seller</DialogTitle>
                    <DialogDescription>Pick one.</DialogDescription>
                </DialogContent>
            </Dialog>
        </>
    );
}

function StateAlert() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>Mark complete</button>
            <AlertDialog open={open} onOpenChange={setOpen}>
                <AlertDialogContent>
                    <AlertDialogTitle>Sure?</AlertDialogTitle>
                    <AlertDialogDescription>Really.</AlertDialogDescription>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

// The admin pattern: a row ⋯ menu item opens a confirm dialog. The item unmounts with the menu.
function MenuAlert() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <RowActions label="Actions for Ada">
                <DropdownMenuItem onSelect={() => setOpen(true)}>Delete conversation</DropdownMenuItem>
            </RowActions>
            <AlertDialog open={open} onOpenChange={setOpen}>
                <AlertDialogContent>
                    <AlertDialogTitle>Delete?</AlertDialogTitle>
                    <AlertDialogDescription>For good.</AlertDialogDescription>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

describe('useReturnFocus in shadcn dialogs', () => {
    it('Esc on a state-driven Dialog returns focus to the button that opened it', async () => {
        render(<StateDialog />);
        const opener = screen.getByRole('button', { name: 'Replace' });
        await userEvent.click(opener);
        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(opener).toHaveFocus();
    });

    it('Cancel on a state-driven AlertDialog returns focus too', async () => {
        render(<StateAlert />);
        const opener = screen.getByRole('button', { name: 'Mark complete' });
        await userEvent.click(opener);
        await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
        expect(opener).toHaveFocus();
    });

    it('a dialog opened from a dropdown item returns focus to the menu button, not <body>', async () => {
        render(<MenuAlert />);
        const trigger = screen.getByRole('button', { name: 'Actions for Ada' });
        trigger.focus();
        await userEvent.keyboard('{Enter}');
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete conversation' }));
        expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
        await waitFor(() => expect(trigger).toHaveFocus());
    });
});
