'use client';

import { useState } from 'react';
import { Download, FileText, Film } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { getFullMediaUrl } from '@/lib/api';
import { formatBytes, isImageName, isVideoName, nameFromUrl } from '@/lib/chat-attachments';
import { cn } from '@/lib/utils';

/**
 * Chat file links are signed and expire after an hour (backend apps/chat/media.py).
 * `download=1` asks the server for a download, since the `download` attribute is
 * ignored for links to another origin (the API host).
 */
export function downloadUrl(href) {
    if (!href) return '';
    return `${href}${href.includes('?') ? '&' : '?'}download=1`;
}

/**
 * A chat attachment inside a message bubble: an image that opens in a lightbox, an
 * inline video player, or a file chip. Used by the public widget and the admin /
 * client / seller chats.
 *
 * `tone="mine"` styles it for a bubble on the primary colour.
 */
export default function MessageAttachment({ url, name, size, tone = 'theirs', className }) {
    // An image or video that fails to load (usually an expired link) falls back to the chip.
    const [failed, setFailed] = useState(false);
    if (!url) return null;
    const href = getFullMediaUrl(url);
    const fileName = name || nameFromUrl(url) || 'Attachment';
    const mine = tone === 'mine';

    if (!failed && isImageName(fileName)) {
        return <ImageAttachment href={href} fileName={fileName} mine={mine} className={className} onError={() => setFailed(true)} />;
    }
    if (!failed && isVideoName(fileName)) {
        return <VideoAttachment href={href} fileName={fileName} size={size} mine={mine} className={className} onError={() => setFailed(true)} />;
    }
    return <FileChip href={href} fileName={fileName} size={size} mine={mine} className={className} failed={failed} />;
}

function ImageAttachment({ href, fileName, mine, className, onError }) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <button
                    type="button"
                    className={cn(
                        'block cursor-zoom-in overflow-hidden rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        mine ? 'border-primary-foreground/20' : 'border-border',
                        className
                    )}
                    aria-label={`View ${fileName} full size`}
                >
                    {/* eslint-disable-next-line @next/next/no-img-element -- user upload from the API host, size unknown */}
                    <img
                        src={href}
                        alt={fileName}
                        loading="lazy"
                        onError={onError}
                        className="block max-h-60 w-full max-w-60 object-cover"
                    />
                </button>
            </DialogTrigger>
            <DialogContent className="max-h-[95vh] w-auto max-w-[95vw] gap-3 p-3 sm:max-w-[90vw]" data-testid="image-lightbox">
                {/* As tall as the close button (top-2, size-11), so the image starts below it. */}
                <DialogTitle className="truncate pr-12 text-sm leading-9">{fileName}</DialogTitle>
                <DialogDescription className="sr-only">Full-size image from the conversation.</DialogDescription>
                {/* eslint-disable-next-line @next/next/no-img-element -- user upload from the API host, size unknown */}
                <img src={href} alt={fileName} className="mx-auto block max-h-[75vh] max-w-full rounded-md object-contain" />
                <DialogFooter>
                    <Button asChild variant="outline" size="sm" className="cursor-pointer">
                        <a href={downloadUrl(href)} rel="noopener noreferrer">
                            <Download className="size-4" aria-hidden="true" />
                            Download
                        </a>
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function VideoAttachment({ href, fileName, size, mine, className, onError }) {
    return (
        <div
            className={cn(
                // A real width (not w-full): the bubble sizes to its content, so a
                // w-full player would shrink until its controls no longer fit.
                'w-80 max-w-full overflow-hidden rounded-lg border',
                mine ? 'border-primary-foreground/20' : 'border-border bg-card',
                className
            )}
        >
            <video
                src={href}
                controls
                preload="metadata"
                playsInline
                onError={onError}
                className="block aspect-video w-full bg-black"
                aria-label={fileName}
                data-testid="chat-video"
            />
            <div className="flex items-center gap-2 px-2.5 py-1.5">
                <Film className="size-4 shrink-0 opacity-75" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{fileName}</span>
                    {size != null && (
                        <span className={cn('block font-mono text-[11px]', mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
                            {formatBytes(size)}
                        </span>
                    )}
                </span>
                <Button asChild variant="ghost" size="icon" className="size-8 shrink-0 cursor-pointer">
                    <a href={downloadUrl(href)} rel="noopener noreferrer" aria-label={`Download ${fileName}`} title="Download">
                        <Download className="size-4" aria-hidden="true" />
                    </a>
                </Button>
            </div>
        </div>
    );
}

function FileChip({ href, fileName, size, mine, className, failed }) {
    return (
        <a
            href={downloadUrl(href)}
            rel="noopener noreferrer"
            className={cn(
                'flex min-h-11 max-w-60 items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                mine
                    ? 'border-primary-foreground/25 bg-primary-foreground/10 hover:bg-primary-foreground/15'
                    : 'border-border bg-card hover:bg-accent',
                className
            )}
        >
            <FileText className="size-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{fileName}</span>
                {failed ? (
                    <span className={cn('block text-xs', mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
                        Couldn&apos;t load. Reopen the chat to refresh the link.
                    </span>
                ) : (
                    size != null && (
                        <span className={cn('block font-mono text-xs', mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
                            {formatBytes(size)}
                        </span>
                    )
                )}
            </span>
            <Download className="size-4 shrink-0 opacity-75" aria-hidden="true" />
            <span className="sr-only">Download</span>
        </a>
    );
}
