'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Briefcase, ImageIcon, Loader2, Mail, MessageSquare, Trash2, Upload, UserCog, UserPlus } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { useAdminServices } from '@/hooks/useAdminServices';
import { usePatchProject, usePortfolioImage } from '@/hooks/useAdminProjects';
import { PRIORITIES, STAGE_LABEL, STAGES, STATUSES, usd } from '@/lib/project-meta';
import DeadlineCountdown from './DeadlineCountdown';
import LocalTime from './LocalTime';
import ReplaceSellerDialog from './ReplaceSellerDialog';
import { DeadlineText, PriorityLabel, ProjectStatusBadge } from './ProjectBits';

const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

function Row({ label, children }) {
    return (
        <div className="flex items-start justify-between gap-3 py-2 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right text-foreground">{children}</dd>
        </div>
    );
}

const CUSTOM = 'none';

/** Staff pick the project's service; "Custom project" clears it. The price (value) is not touched. */
function ServiceSelect({ project, locked, patch }) {
    const { data: services = [], isPending } = useAdminServices();
    const current = project.service_id ?? project.service;
    const value = current == null ? CUSTOM : String(current);
    // Keep the current service selectable even if it is missing from the list (e.g. still loading).
    const options = services.some((s) => String(s.id) === value) || value === CUSTOM
        ? services
        : [{ id: current, title: project.service_title || String(current) }, ...services];

    if (locked) {
        return project.service_title ? <span>{project.service_title}</span> : <span className="text-muted-foreground">Custom project</span>;
    }
    return (
        <div className="flex flex-col items-end gap-1">
            <Select
                value={value}
                onValueChange={(v) => patch.mutate({ service: v === CUSTOM ? null : v })}
                disabled={patch.isPending || isPending}
            >
                <SelectTrigger className="h-8 w-44" aria-label="Service">
                    <SelectValue placeholder="Choose a service" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={CUSTOM}>Custom project</SelectItem>
                    {options.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                            {s.title}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            {current != null && (
                <Link href={`/admin/services/${current}/edit`} className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                    Edit service
                </Link>
            )}
        </div>
    );
}

function DetailsCard({ project, locked }) {
    const patch = usePatchProject(project.id);
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Details</CardTitle>
            </CardHeader>
            <CardContent>
                <dl className="divide-y divide-border">
                    {/* Staff can set any status (cancelled → active, completed → active…) and move any stage. */}
                    <Row label="Status">
                        <Select value={project.status} onValueChange={(status) => patch.mutate({ status })} disabled={patch.isPending}>
                            <SelectTrigger className="h-8 w-36" aria-label="Status">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {STATUSES.map((s) => (
                                    <SelectItem key={s.value} value={s.value}>
                                        <ProjectStatusBadge status={s.value} />
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Row>
                    <Row label="Stage">
                        <Select value={project.stage} onValueChange={(stage) => patch.mutate({ stage })} disabled={patch.isPending}>
                            <SelectTrigger className="h-8 w-36" aria-label="Stage">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {STAGES.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {STAGE_LABEL[s]}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Row>
                    <Row label="Priority">
                        {locked ? (
                            <PriorityLabel priority={project.priority} />
                        ) : (
                            <Select value={project.priority} onValueChange={(priority) => patch.mutate({ priority })} disabled={patch.isPending}>
                                <SelectTrigger className="h-8 w-36" aria-label="Priority">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PRIORITIES.map((p) => (
                                        <SelectItem key={p} value={p}>
                                            <PriorityLabel priority={p} className="text-foreground" />
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </Row>
                    <Row label="Value">
                        <span className="tabular-nums">{usd(project.value)}</span>
                    </Row>
                    <Row label="Deadline">
                        <div className="flex flex-col items-end gap-1.5">
                            <DeadlineText deadline={project.deadline} className="items-end" />
                            {['active', 'on_hold'].includes(project.status) && <DeadlineCountdown deadline={project.deadline} />}
                        </div>
                    </Row>
                    <Row label="Service">
                        <ServiceSelect project={project} locked={locked} patch={patch} />
                    </Row>
                    <Row label="Created">{project.created_at ? new Date(project.created_at).toLocaleDateString() : '—'}</Row>
                </dl>
            </CardContent>
        </Card>
    );
}

function PersonCard({ title, name, subtitle, email, avatar, timeZone, children }) {
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">{title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                    <Avatar className="size-10">
                        {avatar && <AvatarImage src={getFullAvatarUrl(avatar)} alt="" />}
                        <AvatarFallback className="text-xs">{initials(name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{name}</p>
                        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
                    </div>
                </div>
                {email && (
                    <a href={`mailto:${email}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                        <Mail className="size-4" aria-hidden />
                        <span className="truncate">{email}</span>
                    </a>
                )}
                <LocalTime timeZone={timeZone} />
                {children}
            </CardContent>
        </Card>
    );
}

function ClientCard({ project }) {
    const c = project.client ?? project.client_profile;
    if (!c) return null;
    const name = c.full_name || c.name || project.client_name || c.username;
    return (
        <PersonCard
            title="Client"
            name={name}
            subtitle={[c.company_name, c.country].filter(Boolean).join(' · ') || c.id}
            email={c.email}
            avatar={c.avatar}
            timeZone={c.timezone}
        >
            <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/projects?client=${encodeURIComponent(c.id)}&view=list`}>
                        <Briefcase />
                        All projects
                    </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/communications?client=${encodeURIComponent(c.id)}`}>
                        <MessageSquare />
                        Messages
                    </Link>
                </Button>
            </div>
        </PersonCard>
    );
}

function SellerCard({ project, locked }) {
    const [replacing, setReplacing] = useState(false);
    const s = project.seller_profile;
    const name = s?.display_name || s?.full_name || s?.name || project.assigned_to_name;
    const assigned = project.assigned_to != null || Boolean(name);

    return (
        <>
            {assigned ? (
                <PersonCard
                    title="Assigned seller"
                    name={name}
                    subtitle={[s?.id, s?.seller_level].filter(Boolean).join(' · ') || s?.title_headline}
                    email={s?.email}
                    avatar={s?.avatar || project.assigned_to_avatar}
                    timeZone={s?.timezone}
                >
                    <div className="flex flex-wrap gap-2">
                        {project.assigned_to != null && (
                            <Button asChild variant="outline" size="sm">
                                <Link href={`/admin/projects?seller=${encodeURIComponent(project.assigned_to)}&view=list`}>
                                    <Briefcase />
                                    All projects
                                </Link>
                            </Button>
                        )}
                        {s?.id && (
                            <Button asChild variant="outline" size="sm">
                                <Link href={`/admin/communications?seller=${encodeURIComponent(s.id)}`}>
                                    <MessageSquare />
                                    Messages
                                </Link>
                            </Button>
                        )}
                        {!locked && (
                            <Button variant="outline" size="sm" onClick={() => setReplacing(true)}>
                                <UserCog />
                                Replace
                            </Button>
                        )}
                    </div>
                </PersonCard>
            ) : (
                <Card className="gap-3">
                    <CardHeader>
                        <CardTitle className="text-sm">Assigned seller</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <p className="text-sm text-muted-foreground">No seller on this project yet.</p>
                        {!locked && (
                            <Button variant="outline" size="sm" onClick={() => setReplacing(true)}>
                                <UserPlus />
                                Assign seller
                            </Button>
                        )}
                    </CardContent>
                </Card>
            )}
            <ReplaceSellerDialog project={project} open={replacing} onOpenChange={setReplacing} />
        </>
    );
}

function PortfolioImageCard({ project, locked }) {
    const image = usePortfolioImage(project.id);
    const input = useRef(null);
    const [confirmRemove, setConfirmRemove] = useState(false);
    const src = project.portfolio_image || project.completion_image_url;
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Portfolio image</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {src ? (
                    // eslint-disable-next-line @next/next/no-img-element -- media from the API host
                    <img src={getFullAvatarUrl(src)} alt={`Deliverable for ${project.title}`} className="aspect-video w-full rounded-md border border-border object-cover" />
                ) : (
                    <div className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-muted-foreground">
                        <ImageIcon className="size-5" aria-hidden />
                        <span className="text-xs">No image yet</span>
                    </div>
                )}
                <p className="text-xs text-muted-foreground">Shown to the client when the project completes, and used in the portfolio if they agree.</p>
                {!locked && (
                    <div className="flex gap-2">
                        <input
                            ref={input}
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            tabIndex={-1}
                            aria-hidden
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) image.mutate(f);
                                e.target.value = '';
                            }}
                        />
                        <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={image.isPending}>
                            {image.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
                            {src ? 'Replace' : 'Upload'}
                        </Button>
                        {src && (
                            <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)} disabled={image.isPending}>
                                <Trash2 />
                                Remove
                            </Button>
                        )}
                    </div>
                )}
                <ConfirmDialog
                    open={confirmRemove}
                    onOpenChange={setConfirmRemove}
                    title="Remove the portfolio image?"
                    description="The client will no longer see it on this project."
                    confirmLabel="Remove image"
                    pending={image.isPending}
                    onConfirm={() => image.mutate(null, { onSuccess: () => setConfirmRemove(false) })}
                />
            </CardContent>
        </Card>
    );
}

export default function ProjectAside({ project, locked }) {
    return (
        <div className="space-y-4">
            <DetailsCard project={project} locked={locked} />
            <ClientCard project={project} />
            <SellerCard project={project} locked={locked} />
            <PortfolioImageCard project={project} locked={locked} />
        </div>
    );
}
