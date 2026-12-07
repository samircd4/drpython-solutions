'use client';

import { useRef, useState } from 'react';
import { ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import { usePortfolioImage } from '@/hooks/useAdminProjects';
import { useSellerPortfolioImage } from '@/hooks/useProjectDetail';
import { ACCEPTED_IMAGE_TYPES } from '@/lib/media';

function ImageControls({ project, src, image }) {
    const input = useRef(null);
    const [confirmRemove, setConfirmRemove] = useState(false);
    return (
        <div className="flex gap-2">
            <Input
                ref={input}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES}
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
            <ConfirmDialog
                open={confirmRemove}
                onOpenChange={setConfirmRemove}
                title="Remove the portfolio image?"
                description={`The client will no longer see it on ${project.title}.`}
                confirmLabel="Remove image"
                pending={image.isPending}
                onConfirm={() => image.mutate(null, { onSuccess: () => setConfirmRemove(false) })}
            />
        </div>
    );
}

const StaffControls = (props) => <ImageControls {...props} image={usePortfolioImage(props.project.id)} />;
const SellerControls = (props) => <ImageControls {...props} image={useSellerPortfolioImage(props.project.id)} />;

/** The deliverable image the client sees when reviewing (staff and the assigned seller only). */
export default function PortfolioImageCard({ project, viewer, locked }) {
    const src = project.portfolio_image || project.completion_image_url;
    const Controls = viewer === 'staff' ? StaffControls : SellerControls;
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
                <p className="text-xs text-muted-foreground">Shown to the client when they review the project, and in the portfolio if they agree.</p>
                {!locked && <Controls project={project} src={src} />}
            </CardContent>
        </Card>
    );
}
