'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Briefcase, ImageIcon, Loader2, Mail, MessageSquare, Star, Trash2, Upload } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { useAdminReviews, reviewAverage } from '@/hooks/useAdminReviews';
import { usePatchProject, usePortfolioImage } from '@/hooks/useAdminProjects';
import { PRIORITIES, STAGE_LABEL, STAGES, STATUSES, usd } from '@/lib/project-meta';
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
                        <DeadlineText deadline={project.deadline} className="items-end" />
                    </Row>
                    <Row label="Service">
                        {project.service_title ? (
                            <Link
                                href={`/admin/services/${project.service_id ?? project.service}/edit`}
                                className="underline-offset-4 hover:underline"
                            >
                                {project.service_title}
                            </Link>
                        ) : (
                            <span className="text-muted-foreground">Custom project</span>
                        )}
                    </Row>
                    <Row label="Created">{project.created_at ? new Date(project.created_at).toLocaleDateString() : '—'}</Row>
                </dl>
            </CardContent>
        </Card>
    );
}

function PersonCard({ title, name, subtitle, email, avatar, children }) {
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
        >
            <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/projects?client=${encodeURIComponent(c.id)}&view=list`}>
                        <Briefcase />
                        All projects
                    </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                    <Link href="/admin/communications">
                        <MessageSquare />
                        Messages
                    </Link>
                </Button>
            </div>
        </PersonCard>
    );
}

function SellerCard({ project }) {
    const s = project.seller_profile;
    const name = s?.name || s?.full_name || project.assigned_to_name;
    if (!name) return null;
    return (
        <PersonCard
            title="Assigned seller"
            name={name}
            subtitle={s?.title_headline || s?.seller_level}
            avatar={s?.avatar || project.assigned_to_avatar}
        />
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

function ReviewCard({ project }) {
    const { data } = useAdminReviews();
    const review = data?.find((r) => r.project_id === project.id);
    if (!review) return null;
    const avg = reviewAverage(review);
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                    <Star className="size-4 fill-primary text-primary" aria-hidden />
                    Client review
                    <span className="ml-auto tabular-nums">{avg ?? '—'} / 5</span>
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
                <dl className="grid grid-cols-3 gap-2 text-center">
                    {[
                        ['Communication', review.rating_communication],
                        ['Quality', review.rating_quality],
                        ['Timeliness', review.rating_timeliness],
                    ].map(([label, v]) => (
                        <div key={label} className="rounded-md border border-border py-1.5">
                            <dd className="font-semibold tabular-nums text-foreground">{v}</dd>
                            <dt className="text-xs text-muted-foreground">{label}</dt>
                        </div>
                    ))}
                </dl>
                {review.comment && <p className="text-muted-foreground">“{review.comment}”</p>}
                <p className="text-xs text-muted-foreground">
                    Portfolio use: {review.accept_portfolio_image ? 'allowed' : 'not allowed'}
                </p>
            </CardContent>
        </Card>
    );
}

export default function ProjectAside({ project, locked }) {
    return (
        <div className="space-y-4">
            <DetailsCard project={project} locked={locked} />
            <ClientCard project={project} />
            <SellerCard project={project} />
            <ReviewCard project={project} />
            <PortfolioImageCard project={project} locked={locked} />
        </div>
    );
}
