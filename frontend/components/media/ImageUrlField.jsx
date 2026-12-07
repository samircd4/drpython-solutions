'use client';

import { useRef, useState } from 'react';
import { FileInput, ImageOff, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ACCEPTED_IMAGE_TYPES, imageSrc } from '@/lib/media';

/**
 * One image: a URL input with an Upload button, or (`allowUrl={false}`) upload from the computer
 * only, as in the service editor. The preview always shows the saved value: a failed upload
 * leaves the field as it was (and says so in a toast) instead of showing a local blob.
 * Spread a react-hook-form `field` into it: `value`, `onChange`, `onBlur`, `name`, `disabled`.
 * `useUpload`: the upload mutation hook for the area (e.g. useUploadCmsImage), resolving to a URL.
 * `onInsert(url)`, when given, adds an "Insert into content" button under the preview.
 * `label`: what the image is, for the upload-only button ("Upload cover image").
 * Shared by the CMS editor and the admin/seller service editor.
 */
export default function ImageUrlField({
    id,
    value,
    onChange,
    onBlur,
    name,
    disabled,
    onInsert,
    useUpload,
    allowUrl = true,
    label = 'image',
    ref,
    ...aria
}) {
    const fileRef = useRef(null);
    const upload = useUpload();
    const [broken, setBroken] = useState(false);
    const busy = disabled || upload.isPending;
    const choose = () => fileRef.current?.click();

    function pick(file) {
        if (!file) return;
        upload.mutate(file, {
            onSuccess: (url) => {
                setBroken(false);
                onChange(url);
            },
        });
    }

    const spinnerOr = (icon) => (upload.isPending ? <Loader2 className="animate-spin" /> : icon);

    return (
        <div className="space-y-2">
            {allowUrl ? (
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
                    <Button type="button" variant="outline" className="h-9" onClick={choose} disabled={busy}>
                        {spinnerOr(<Upload />)}
                        {upload.isPending ? 'Uploading…' : 'Upload'}
                    </Button>
                </div>
            ) : (
                !value && (
                    <button
                        ref={ref}
                        id={id}
                        type="button"
                        onClick={choose}
                        onBlur={onBlur}
                        disabled={busy}
                        className="flex h-36 w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-border bg-muted/30 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        {...aria}
                    >
                        {upload.isPending ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5" />}
                        {upload.isPending ? 'Uploading…' : `Upload ${label}`}
                        <span className="text-xs">From your computer</span>
                    </button>
                )
            )}
            <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES}
                className="hidden"
                tabIndex={-1}
                aria-hidden
                data-testid={`${name ?? 'image'}-file-input`}
                onChange={(e) => {
                    pick(e.target.files?.[0]);
                    e.target.value = ''; // let the same file be picked again
                }}
            />
            {value ? (
                <div className="relative h-36 overflow-hidden rounded-md border border-border bg-muted">
                    {broken ? (
                        <div className="flex size-full items-center justify-center gap-2 text-sm text-muted-foreground">
                            <ImageOff className="size-4" aria-hidden />
                            This image could not be loaded.
                        </div>
                    ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- remote or uploaded media
                        <img src={imageSrc(value)} alt={`${label[0].toUpperCase()}${label.slice(1)} preview`} className="size-full object-cover" onError={() => setBroken(true)} />
                    )}
                    <div className="absolute top-2 right-2 flex gap-1.5">
                        {!allowUrl && (
                            <Button
                                ref={ref}
                                id={id}
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-7"
                                onClick={choose}
                                disabled={busy}
                            >
                                {spinnerOr(<RefreshCw />)}
                                {upload.isPending ? 'Uploading…' : 'Replace'}
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            className="size-7"
                            onClick={() => {
                                setBroken(false);
                                onChange('');
                            }}
                            disabled={busy}
                            aria-label={`Remove ${label}`}
                        >
                            <X />
                        </Button>
                    </div>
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
