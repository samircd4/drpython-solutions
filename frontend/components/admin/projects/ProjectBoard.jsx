'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Calendar, GripVertical, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { OPEN_STATUSES, PRIORITIES, STAGE_LABEL, STAGES, deadlineLabel, paidOfTotal, usd } from '@/lib/project-meta';
import { PriorityLabel, ProgressMeter, ProjectStatusBadge } from './ProjectBits';
import ProjectQuickActions from './ProjectQuickActions';

function CardMenu({ project, onPatch }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`Actions for ${project.id}`}>
                    <MoreHorizontal />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
                <ProjectQuickActions project={project} onPatch={onPatch} />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function BoardCard({ project, onPatch, dragging, onDragStart, onDragEnd, canDrag }) {
    // Staff can drag any card, closed ones included (dropping a completed card elsewhere reopens it).
    const draggable = canDrag;
    const due = deadlineLabel(project.deadline);
    return (
        <article
            draggable={draggable}
            onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', project.id);
                e.dataTransfer.effectAllowed = 'move';
                onDragStart(project.id);
            }}
            onDragEnd={onDragEnd}
            aria-roledescription="Draggable project card"
            className={cn(
                'group rounded-md border border-border bg-card p-3 shadow-xs transition-[border-color,opacity] duration-150 hover:border-primary/40',
                draggable && 'cursor-grab active:cursor-grabbing',
                dragging && 'opacity-40',
            )}
        >
            <div className="mb-2 flex items-center gap-2">
                {draggable && <GripVertical aria-hidden className="size-3.5 shrink-0 text-muted-foreground/60" />}
                <span className="font-mono text-xs text-muted-foreground">{project.id}</span>
                <PriorityLabel priority={project.priority} className="ml-auto" />
                <CardMenu project={project} onPatch={onPatch} />
            </div>
            <Link
                href={`/admin/projects/${project.id}`}
                className="line-clamp-2 text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                draggable={false}
            >
                {project.title}
            </Link>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{project.client_name || 'No client'} · {project.seller_name || 'Unassigned'}</p>
            {project.status && project.status !== 'active' && <ProjectStatusBadge status={project.status} className="mt-2" />}
            <ProgressMeter project={project} className="mt-3" />
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-xs">
                <span className="font-medium tabular-nums text-foreground">{paidOfTotal(project)}</span>
                {due && (
                    <span
                        className={cn(
                            'inline-flex items-center gap-1',
                            due.tone === 'danger' ? 'text-red-400' : due.tone === 'pending' ? 'text-yellow-400' : 'text-muted-foreground',
                        )}
                    >
                        <Calendar className="size-3" aria-hidden />
                        {due.text}
                    </span>
                )}
            </div>
        </article>
    );
}

const PRIORITY_RANK = Object.fromEntries(PRIORITIES.map((p, i) => [p, i]));
const OPEN = new Set(OPEN_STATUSES);

/** Most urgent first: priority (Critical → Low), then nearest deadline, then no deadline. */
export function byUrgency(a, b) {
    const pr = (PRIORITY_RANK[a.priority] ?? PRIORITIES.length) - (PRIORITY_RANK[b.priority] ?? PRIORITIES.length);
    if (pr) return pr;
    if (a.deadline && b.deadline) return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0;
    return a.deadline ? -1 : b.deadline ? 1 : 0;
}

/**
 * Kanban by stage. Drag a card to another column, or use its menu → Move to stage (keyboard, touch).
 * Column totals count open projects only (active or on hold).
 */
export default function ProjectBoard({ projects, onPatch }) {
    const [draggingId, setDraggingId] = useState(null);
    const [overStage, setOverStage] = useState(null);
    // Native drag and drop doesn't fire on touch screens: there the card menu is the way to move.
    const canDrag = !useMediaQuery('(pointer: coarse)');

    return (
        // Full width: the stages share the row equally; below ~12rem per column it scrolls sideways.
        <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
            <div
                className="grid min-w-[60rem] gap-3"
                style={{ gridTemplateColumns: `repeat(${STAGES.length}, minmax(0, 1fr))` }}
            >
                {STAGES.map((stage) => {
                    const items = projects.filter((p) => p.stage === stage).sort(byUrgency);
                    const total = items.filter((p) => OPEN.has(p.status)).reduce((s, p) => s + Number(p.value || 0), 0);
                    const isOver = overStage === stage;
                    return (
                        <section
                            key={stage}
                            aria-label={`${STAGE_LABEL[stage]}: ${items.length} project${items.length === 1 ? '' : 's'}`}
                            onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (overStage !== stage) setOverStage(stage);
                            }}
                            onDragLeave={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget)) setOverStage(null);
                            }}
                            onDrop={(e) => {
                                e.preventDefault();
                                setOverStage(null);
                                const id = e.dataTransfer.getData('text/plain');
                                const project = projects.find((p) => p.id === id);
                                if (project && project.stage !== stage) onPatch(id, { stage });
                            }}
                            className={cn(
                                'flex min-h-64 flex-col rounded-lg border bg-muted/30 transition-colors duration-150',
                                isOver ? 'border-primary bg-primary/5' : 'border-border',
                            )}
                        >
                            <header className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                                <h3 className="text-sm font-medium text-foreground">{STAGE_LABEL[stage]}</h3>
                                <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">
                                    {items.length}
                                </span>
                                <span className="ml-auto text-xs tabular-nums text-muted-foreground">{usd(total)}</span>
                            </header>
                            <div className="flex flex-1 flex-col gap-2 p-2">
                                {items.map((p) => (
                                    <BoardCard
                                        key={p.id}
                                        project={p}
                                        onPatch={onPatch}
                                        dragging={draggingId === p.id}
                                        canDrag={canDrag}
                                        onDragStart={setDraggingId}
                                        onDragEnd={() => {
                                            setDraggingId(null);
                                            setOverStage(null);
                                        }}
                                    />
                                ))}
                                {items.length === 0 && (
                                    <p
                                        className={cn(
                                            'flex flex-1 items-center justify-center rounded-md border border-dashed px-2 py-6 text-center text-xs',
                                            isOver ? 'border-primary text-foreground' : 'border-border text-muted-foreground',
                                        )}
                                    >
                                        {isOver ? `Drop to move to ${STAGE_LABEL[stage]}` : 'No projects'}
                                    </p>
                                )}
                            </div>
                        </section>
                    );
                })}
            </div>
        </div>
    );
}
