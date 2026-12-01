'use client';

import { Download, FileText } from 'lucide-react';
import { getFullMediaUrl } from '@/lib/api';
import { formatBytes, isImageName, nameFromUrl } from '@/lib/chat-attachments';
import { cn } from '@/lib/utils';

/**
 * A chat attachment inside a message bubble: an image thumbnail or a file chip.
 * Used by the public widget and the admin / client dashboard chats.
 *
 * `tone="mine"` styles it for a bubble on the primary colour.
 */
export default function MessageAttachment({ url, name, size, tone = 'theirs', className }) {
    if (!url) return null;
    const href = getFullMediaUrl(url);
    const fileName = name || nameFromUrl(url) || 'Attachment';
    const mine = tone === 'mine';

    if (isImageName(fileName)) {
        return (
            <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                    'block overflow-hidden rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    mine ? 'border-primary-foreground/20' : 'border-border',
                    className
                )}
            >
                {/* eslint-disable-next-line @next/next/no-img-element -- user upload from the API host, size unknown */}
                <img
                    src={href}
                    alt={fileName}
                    loading="lazy"
                    className="block max-h-60 w-full max-w-60 object-cover"
                />
                <span className="sr-only">Open image in a new tab</span>
            </a>
        );
    }

    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            download={fileName}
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
                {size != null && (
                    <span className={cn('block font-mono text-xs', mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
                        {formatBytes(size)}
                    </span>
                )}
            </span>
            <Download className="size-4 shrink-0 opacity-75" aria-hidden="true" />
            <span className="sr-only">Download</span>
        </a>
    );
}
