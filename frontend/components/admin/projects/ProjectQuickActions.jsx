'use client';

import Link from 'next/link';
import { ArrowRightLeft, CircleDot, ExternalLink } from 'lucide-react';
import {
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { STAGE_LABEL, STAGES, STATUSES } from '@/lib/project-meta';

/**
 * Menu items for a project row or card: open, move to any stage, set any status.
 * Staff can move or reopen any project (cancelled → active, completed → active…); the server keeps
 * Complete ⇔ completed in step. `onPatch(id, { stage } | { status })`.
 */
export default function ProjectQuickActions({ project, onPatch }) {
    return (
        <>
            <DropdownMenuItem asChild className="cursor-pointer">
                <Link href={`/admin/projects/${project.id}`}>
                    <ExternalLink />
                    Open project
                </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
                <DropdownMenuSubTrigger className="cursor-pointer">
                    <ArrowRightLeft className="size-4 text-muted-foreground" />
                    Move to stage
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-44">
                    <DropdownMenuLabel className="text-xs text-muted-foreground">Stage</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                        value={project.stage}
                        onValueChange={(stage) => stage !== project.stage && onPatch(project.id, { stage })}
                    >
                        {STAGES.map((s) => (
                            <DropdownMenuRadioItem key={s} value={s} className="cursor-pointer">
                                {STAGE_LABEL[s]}
                            </DropdownMenuRadioItem>
                        ))}
                    </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
                <DropdownMenuSubTrigger className="cursor-pointer">
                    <CircleDot className="size-4 text-muted-foreground" />
                    Set status
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-44">
                    <DropdownMenuLabel className="text-xs text-muted-foreground">Status</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                        value={project.status}
                        onValueChange={(status) => status !== project.status && onPatch(project.id, { status })}
                    >
                        {STATUSES.map((s) => (
                            <DropdownMenuRadioItem key={s.value} value={s.value} className="cursor-pointer">
                                {s.label}
                            </DropdownMenuRadioItem>
                        ))}
                    </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
            </DropdownMenuSub>
        </>
    );
}
