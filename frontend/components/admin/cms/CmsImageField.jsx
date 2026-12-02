'use client';

import { useRef, useState } from 'react';
import { FileInput, ImageOff, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useUploadCmsImage } from '@/hooks/useAdminCms';

/**
 * Image URL input with an Upload button. The preview always shows the saved value: a failed
 * upload leaves the field as it was (and says so in a toast) instead of showing a local blob.
 * Spread a react-hook-form `field` into it: `value`, `onChange`, `onBlur`, `name`, `disabled`.
 * `onInsert(url)`, when given, adds an "Insert into content" button under the preview.
 */
export default function CmsImageField({ id, value, onChange, onBlur, name, disabled, onInsert, ref, ...aria }) {
    const fileRef = useRef(null);
    const upload = useUploadCmsImage();
    const [broken, setBroken] = useState(false);
    const busy = disabled || upload.isPending;

    function pick(file) {
        if (!file) return;
        upload.mutate(file, {
            onSuccess: (url) => {
                setBroken(false);
                onChange(url);
            },
        });
    }

    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <Input
                    ref={ref} // react-hook-form focuses the field on a validation error
                    id={id}
                    name={name}
                    type="url"
                    inputMode="url"
                    className="h-9"
                    placeholder="https://…"
                    value={value ?? ''}
                    onChange={(e) => {
                        setBroken(false);
                        onChange(e.target.value);
                    }}
                    onBlur={onBlur}
                    disabled={busy}
                    {...aria}
                />
                <Button type="button" variant="outline" className="h-9" onClick={() => fileRef.current?.click()} disabled={busy}>
                    {upload.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
                    {upload.isPending ? 'Uploading…' : 'Upload'}
                </Button>
                <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    tabIndex={-1}
                    aria-hidden
                    onChange={(e) => {
                        pick(e.target.files?.[0]);
                        e.target.value = ''; // let the same file be picked again
                    }}
                />
            </div>
            {value ? (
                <div className="relative h-36 overflow-hidden rounded-md border border-border bg-muted">
                    {broken ? (
                        <div className="flex size-full items-center justify-center gap-2 text-sm text-muted-foreground">
                            <ImageOff className="size-4" aria-hidden />
                            This image could not be loaded.
                        </div>
                    ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- remote or uploaded media
                        <img src={value} alt="Cover preview" className="size-full object-cover" onError={() => setBroken(true)} />
                    )}
                    <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        className="absolute top-2 right-2 size-7"
                        onClick={() => {
                            setBroken(false);
                            onChange('');
                        }}
                        disabled={busy}
                        aria-label="Remove image"
                    >
                        <X />
                    </Button>
                </div>
            ) : null}
            {value && onInsert ? (
                <Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={() => onInsert(value)} disabled={busy}>
                    <FileInput />
                    Insert into content
                </Button>
            ) : null}
        </div>
    );
}
