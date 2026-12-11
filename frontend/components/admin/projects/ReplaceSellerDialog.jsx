'use client';

import { useState } from 'react';
import { Check, Loader2, UserX } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAdminSellers } from '@/hooks/useAdminSellers';
import { useApproveAdminProject, usePatchProject } from '@/hooks/useAdminProjects';
import { cn } from '@/lib/utils';

const NONE = 'none';
const sellerName = (s) => s.display_name || s.full_name || s.username;
const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

/**
 * Search and pick a different seller for the project, or unassign it. Saves `assigned_to` (the seller's user id).
 * With `approve`, it approves a project that needs approval with the picked seller (a seller is required).
 */
export default function ReplaceSellerDialog({ project, open, onOpenChange, approve = false }) {
    const { data: sellers = [], isPending, isError } = useAdminSellers({ enabled: open });
    const patchProject = usePatchProject(project.id);
    const approveProject = useApproveAdminProject(project.id);
    const patch = approve ? approveProject : patchProject;
    const current = project.assigned_to == null ? NONE : String(project.assigned_to);
    const [choice, setChoice] = useState(current);

    const handleOpenChange = (o) => {
        if (o) setChoice(current);
        onOpenChange(o);
    };
    const save = () => {
        const done = { onSuccess: () => onOpenChange(false) };
        if (approve) approveProject.mutate(Number(choice), done);
        else patchProject.mutate({ assigned_to: choice === NONE ? null : Number(choice) }, done);
    };
    const canSave = approve ? choice !== NONE : choice !== current;

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{approve ? 'Approve and assign a seller' : project.assigned_to == null ? 'Assign a seller' : 'Replace the seller'}</DialogTitle>
                    <DialogDescription>
                        {approve
                            ? 'The project becomes active and the seller sees it in their dashboard right away.'
                            : 'The new seller sees this project in their dashboard right away. The previous one loses access.'}
                    </DialogDescription>
                </DialogHeader>

                <Command className="rounded-md border border-border">
                    <CommandInput placeholder="Search by name, ID or level…" />
                    <CommandList className="max-h-64">
                        {isPending ? (
                            <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                                <Loader2 className="size-4 animate-spin" aria-hidden />
                                Loading sellers…
                            </div>
                        ) : isError ? (
                            <p className="py-6 text-center text-sm text-destructive">Could not load sellers. Close and try again.</p>
                        ) : (
                            <>
                                <CommandEmpty>No seller matches.</CommandEmpty>
                                <CommandGroup heading="Sellers">
                                    {sellers
                                        .filter((s) => s.user_id != null)
                                        .map((s) => {
                                            const value = String(s.user_id);
                                            const name = sellerName(s);
                                            return (
                                                <CommandItem
                                                    key={s.id}
                                                    value={value}
                                                    keywords={[name, s.id, s.seller_level, s.email].filter(Boolean)}
                                                    onSelect={() => setChoice(value)}
                                                >
                                                    <Avatar className="size-7">
                                                        {s.avatar && <AvatarImage src={getFullAvatarUrl(s.avatar)} alt="" />}
                                                        <AvatarFallback className="text-[10px]">{initials(name)}</AvatarFallback>
                                                    </Avatar>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-sm text-foreground">{name}</p>
                                                        <p className="truncate text-xs text-muted-foreground">
                                                            {[s.id, s.seller_level].filter(Boolean).join(' · ')}
                                                        </p>
                                                    </div>
                                                    <Check className={cn('size-4', choice === value ? 'opacity-100' : 'opacity-0')} aria-hidden />
                                                </CommandItem>
                                            );
                                        })}
                                </CommandGroup>
                                {!approve && <CommandSeparator />}
                                {!approve && <CommandGroup>
                                    <CommandItem value={NONE} keywords={['unassigned', 'none', 'remove']} onSelect={() => setChoice(NONE)}>
                                        <UserX className="size-4" aria-hidden />
                                        <span className="flex-1">Unassigned</span>
                                        <Check className={cn('size-4', choice === NONE ? 'opacity-100' : 'opacity-0')} aria-hidden />
                                    </CommandItem>
                                </CommandGroup>}
                            </>
                        )}
                    </CommandList>
                </Command>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={patch.isPending}>
                        Cancel
                    </Button>
                    <Button onClick={save} disabled={patch.isPending || !canSave}>
                        {patch.isPending && <Loader2 className="animate-spin" />}
                        {approve ? 'Approve project' : 'Save'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
