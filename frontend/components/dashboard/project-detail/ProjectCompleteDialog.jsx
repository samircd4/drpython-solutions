'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ACCEPTED_IMAGE_TYPES } from '@/lib/media';

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * "Mark complete" for staff, "Deliver project" for the assigned seller (`deliver`; the client then
 * accepts the delivery). The optional preview image is a File that is only uploaded on confirm
 * (api.completeAdminProject / deliverSellerProject), so a failed upload can't look saved.
 * `onConfirm(file | null)`; keep `pending` true until it settles, then close from the caller.
 */
export default function ProjectCompleteDialog({ open, onOpenChange, pending, onConfirm, deliver = false }) {
    const input = useRef(null);
    // { file, url }: the chosen File and its local preview URL. The cleanup revokes a URL once it is
    // replaced, cleared or the dialog unmounts.
    const [picked, setPicked] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => () => picked && URL.revokeObjectURL(picked.url), [picked]);

    const file = picked?.file ?? null;
    const preview = picked?.url ?? '';
    const setFile = (f) => setPicked(f ? { file: f, url: URL.createObjectURL(f) } : null);

    function clear() {
        setFile(null);
        setError('');
        if (input.current) input.current.value = '';
    }

    function pick(f) {
        if (!f) return;
        if (!ACCEPTED_IMAGE_TYPES.split(',').includes(f.type)) return setError('Use a JPEG, PNG, WebP or GIF image.');
        if (f.size > MAX_BYTES) return setError('Images must be 5 MB or smaller.');
        setError('');
        setFile(f);
    }

    function change(next) {
        if (pending) return;
        if (!next) clear();
        onOpenChange(next);
    }

    return (
        <Dialog open={open} onOpenChange={change}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{deliver ? 'Deliver this project?' : 'Mark project complete?'}</DialogTitle>
                    <DialogDescription>
                        {deliver
                            ? 'The client is asked to review the work and accept it, which completes the project.'
                            : 'The client is told the work is finished and asked to leave a review.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-2">
                    <Label htmlFor="completion-image">Preview image (optional)</Label>
                    <p className="text-sm text-muted-foreground">
                        A screenshot of the finished work. The client can agree to it being shown in the portfolio.
                    </p>
                    {preview ? (
                        <div className="relative aspect-video overflow-hidden rounded-lg border border-border bg-muted">
                            {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                            <img src={preview} alt="Completion preview" className="size-full object-cover" />
                            <Button
                                type="button"
                                variant="secondary"
                                size="icon"
                                className="absolute top-2 right-2 size-8"
                                onClick={clear}
                                disabled={pending}
                                aria-label="Remove image"
                            >
                                <X />
                            </Button>
                        </div>
                    ) : (
                        <Button
                            type="button"
                            variant="outline"
                            className="h-auto w-full flex-col gap-1 border-dashed py-8"
                            onClick={() => input.current?.click()}
                            disabled={pending}
                        >
                            <ImagePlus className="size-5" aria-hidden />
                            <span>Choose an image</span>
                            <span className="text-xs font-normal text-muted-foreground">JPEG, PNG, WebP or GIF, up to 5 MB</span>
                        </Button>
                    )}
                    <Input
                        ref={input}
                        id="completion-image"
                        type="file"
                        accept={ACCEPTED_IMAGE_TYPES}
                        className="sr-only"
                        tabIndex={-1}
                        onChange={(e) => pick(e.target.files?.[0])}
                    />
                    {error && (
                        <p role="alert" className="text-sm text-destructive dark:text-red-400">
                            {error}
                        </p>
                    )}
                </div>

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => change(false)} disabled={pending}>
                        Not yet
                    </Button>
                    <Button type="button" onClick={() => onConfirm(file)} disabled={pending}>
                        {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                        {deliver ? 'Deliver project' : 'Mark complete'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
