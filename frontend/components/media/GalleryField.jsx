'use client';

import { useRef, useState } from 'react';
import {
    ArrowLeft,
    ArrowRight,
    FileInput,
    ImageOff,
    ImagePlus,
    Loader2,
    MoreHorizontal,
    Plus,
    Star,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ACCEPTED_IMAGE_TYPES, MAX_GALLERY_IMAGES, imageSrc } from '@/lib/media';

const isHttpUrl = (v) => /^https?:\/\/\S+$/i.test(v.trim());

function Thumb({ src, label }) {
    const [broken, setBroken] = useState(false);
    if (broken) {
        return (
            <div className="flex size-full items-center justify-center text-muted-foreground" title="Could not load">
                <ImageOff className="size-5" aria-hidden />
                <span className="sr-only">{label} could not be loaded</span>
            </div>
        );
    }
    // eslint-disable-next-line @next/next/no-img-element -- remote or uploaded media
    return <img src={imageSrc(src)} alt={label} className="size-full object-cover" onError={() => setBroken(true)} />;
}

/**
 * Ordered gallery of image URLs (max 12). Upload several files at once, add by URL, and per
 * image: move left/right, set as cover (swaps with the current cover), insert into the
 * Markdown body, remove.
 *
 * `value` / `onChange`: the gallery array. `cover` / `onCoverChange`: the cover URL.
 * `onInsert(url)`, optional: put the image into the body at the cursor.
 * `useUpload`: the upload mutation hook for the area (it shows its own error toast).
 * `allowUrl={false}`: upload from the computer only (no "paste an image URL" box).
 */
export default function GalleryField({ id, value = [], onChange, cover, onCoverChange, onInsert, useUpload, allowUrl = true, disabled, ...aria }) {
    const fileRef = useRef(null);
    const upload = useUpload();
    const [uploading, setUploading] = useState(0);
    const [url, setUrl] = useState('');
    const [urlError, setUrlError] = useState('');
    const remaining = MAX_GALLERY_IMAGES - value.length;
    const full = remaining <= 0;
    const busy = disabled || uploading > 0;

    async function uploadFiles(fileList) {
        const files = Array.from(fileList ?? []);
        if (!files.length) return;
        const take = files.slice(0, Math.max(remaining, 0));
        if (take.length < files.length) {
            toast.error(`Only ${MAX_GALLERY_IMAGES} gallery images are allowed; ${files.length - take.length} skipped.`);
        }
        // One at a time, appending as each finishes, so a failure doesn't lose the others.
        let next = [...value];
        for (const [i, file] of take.entries()) {
            setUploading(take.length - i);
            try {
                const uploaded = await upload.mutateAsync(file);
                next = [...next, uploaded];
                onChange(next);
            } catch {
                // The upload hook already shows a toast with the server's reason.
            }
        }
        setUploading(0);
    }

    function addUrl() {
        const v = url.trim();
        if (!isHttpUrl(v)) return setUrlError('Use a full image URL starting with https://.');
        if (value.includes(v)) return setUrlError('That image is already in the gallery.');
        onChange([...value, v]);
        setUrl('');
        setUrlError('');
    }

    const move = (from, to) => {
        const next = [...value];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        onChange(next);
    };

    const setAsCover = (index) => {
        const next = [...value];
        const [picked] = next.splice(index, 1);
        if (cover) next.splice(index, 0, cover); // the old cover takes its place
        onChange(next);
        onCoverChange(picked);
    };

    return (
        <div className="space-y-3" id={id} {...aria}>
            {value.length > 0 ? (
                <ul className="grid grid-cols-3 gap-2" aria-label="Gallery images">
                    {value.map((src, index) => {
                        const label = `Gallery image ${index + 1}`;
                        return (
                            <li key={`${src}-${index}`} className="group relative aspect-video overflow-hidden rounded-md border border-border bg-muted">
                                <Thumb src={src} label={label} />
                                <span className="absolute bottom-1 left-1 rounded bg-background/80 px-1 text-[10px] tabular-nums text-foreground">
                                    {index + 1}
                                </span>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="icon"
                                            className="absolute top-1 right-1 size-7"
                                            disabled={disabled}
                                            aria-label={`Actions for ${label}`}
                                        >
                                            <MoreHorizontal />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-48">
                                        <DropdownMenuItem disabled={index === 0} onSelect={() => move(index, index - 1)}>
                                            <ArrowLeft />
                                            Move earlier
                                        </DropdownMenuItem>
                                        <DropdownMenuItem disabled={index === value.length - 1} onSelect={() => move(index, index + 1)}>
                                            <ArrowRight />
                                            Move later
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setAsCover(index)}>
                                            <Star />
                                            Set as cover
                                        </DropdownMenuItem>
                                        {onInsert && (
                                            <DropdownMenuItem onSelect={() => onInsert(src)}>
                                                <FileInput />
                                                Insert into content
                                            </DropdownMenuItem>
                                        )}
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={() => onChange(value.filter((_, i) => i !== index))}
                                        >
                                            <Trash2 />
                                            Remove
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="text-sm text-muted-foreground">No gallery images yet.</p>
            )}

            <div className="flex items-center justify-between gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy || full}>
                    {uploading > 0 ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                    {uploading > 0 ? `Uploading ${uploading}…` : 'Upload images'}
                </Button>
                <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
                    {value.length} / {MAX_GALLERY_IMAGES}
                </span>
                <input
                    ref={fileRef}
                    type="file"
                    accept={ACCEPTED_IMAGE_TYPES}
                    multiple
                    className="hidden"
                    tabIndex={-1}
                    aria-hidden
                    data-testid="gallery-file-input"
                    onChange={(e) => {
                        uploadFiles(e.target.files);
                        e.target.value = '';
                    }}
                />
            </div>

            {allowUrl && (
                <div className="space-y-1">
                    <div className="flex gap-2">
                        <Input
                            type="url"
                            inputMode="url"
                            className="h-9"
                            placeholder="Or paste an image URL"
                            aria-label="Image URL to add to the gallery"
                            aria-invalid={Boolean(urlError)}
                            value={url}
                            onChange={(e) => {
                                setUrl(e.target.value);
                                setUrlError('');
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault(); // don't submit the whole form
                                    addUrl();
                                }
                            }}
                            disabled={busy || full}
                        />
                        <Button type="button" variant="outline" className="h-9" onClick={addUrl} disabled={busy || full || !url.trim()}>
                            <Plus />
                            Add
                        </Button>
                    </div>
                    {urlError && <p className="text-sm text-destructive dark:text-red-400">{urlError}</p>}
                    {full && <p className="text-xs text-muted-foreground">The gallery is full. Remove an image to add another.</p>}
                </div>
            )}
            {!allowUrl && full && <p className="text-xs text-muted-foreground">The gallery is full. Remove an image to add another.</p>}
        </div>
    );
}
