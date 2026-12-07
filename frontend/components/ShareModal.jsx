'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { SITE_URL } from '@/lib/site';

function TwitterIcon({ className = "" }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
    );
}

function LinkedInIcon({ className = "" }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
            <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
    );
}

function FacebookIcon({ className = "" }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
            <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H7.5v-3H10V9.5C10 7.01 11.49 5.6 13.78 5.6c1.1 0 2.25.2 2.25.2v2.47h-1.27c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.45 3h-2.33v6.8c4.56-.93 8-4.96 8-9.8z" />
        </svg>
    );
}

function WhatsAppIcon({ className = "" }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
            <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2zm.01 1.67c4.54 0 8.24 3.7 8.24 8.24 0 2.2-.86 4.27-2.42 5.82a8.197 8.197 0 0 1-5.83 2.42c-1.47 0-2.91-.39-4.18-1.14l-.3-.18-3.11.82.83-3.03-.2-.31a8.2 8.2 0 0 1-1.26-4.4c0-4.54 3.7-8.24 8.23-8.24zm4.52 11.47c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.16-.29.18-.54.06s-1.05-.39-2.01-1.24c-.74-.66-1.24-1.48-1.39-1.73-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.42.08-.17.04-.32-.02-.44-.06-.13-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.13.17 1.77 2.71 4.29 3.8 2.52 1.09 2.52.73 2.97.68.45-.05 1.47-.6 1.67-1.18.21-.58.21-1.08.15-1.18-.06-.1-.22-.16-.47-.29z" />
        </svg>
    );
}

/**
 * Share a service, post or portfolio item. Public design system v1: the dialog
 * portals outside <PublicPage>, so it carries `theme-light` itself.
 */
export default function ShareModal({ isOpen, onClose, title, description, url, category, image }) {
    const [copied, setCopied] = useState(false);
    const returnFocus = useReturnFocus();
    const [canNativeShare, setCanNativeShare] = useState(false);

    useEffect(() => {
        // navigator.share only exists in the browser; checked after mount to keep SSR markup stable.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
    }, []);

    useEffect(() => {
        if (!copied) return undefined;
        const t = setTimeout(() => setCopied(false), 2500);
        return () => clearTimeout(t);
    }, [copied]);

    const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : SITE_URL);
    const shareTitle = title || 'Dr Python Solutions';
    const shareText = description || shareTitle;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
        } catch {
            /* clipboard blocked: the link stays selectable in the field */
        }
    };

    const handleNativeShare = async () => {
        try {
            await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        } catch {
            /* user closed the share sheet */
        }
    };

    const links = [
        { name: 'X', icon: TwitterIcon, href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareTitle)}&url=${encodeURIComponent(shareUrl)}` },
        { name: 'LinkedIn', icon: LinkedInIcon, href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}` },
        { name: 'Facebook', icon: FacebookIcon, href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}` },
        { name: 'WhatsApp', icon: WhatsAppIcon, href: `https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareTitle} ${shareUrl}`)}` },
    ];

    return (
        <Dialog open={Boolean(isOpen)} onOpenChange={(open) => !open && onClose?.()}>
            <DialogContent {...returnFocus} className="theme-light gap-6 bg-background text-foreground sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="font-display text-2xl font-semibold tracking-tight">Share</DialogTitle>
                    <DialogDescription>Send this page to someone, or copy the link.</DialogDescription>
                </DialogHeader>

                <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-3">
                    {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt="" className="size-16 shrink-0 rounded-lg border border-border object-cover" />
                    ) : null}
                    <div className="min-w-0">
                        {category ? <Badge variant="secondary" className="mb-1">{category}</Badge> : null}
                        <p className="line-clamp-2 font-semibold leading-snug text-foreground">{shareTitle}</p>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    {links.map((l) => (
                        <Button key={l.name} variant="outline" className="h-11 justify-start gap-2" asChild>
                            <a href={l.href} target="_blank" rel="noopener noreferrer">
                                <l.icon className="size-4" />
                                {l.name}
                                <span className="sr-only"> (opens in a new tab)</span>
                            </a>
                        </Button>
                    ))}
                </div>

                {canNativeShare ? (
                    <Button variant="secondary" className="h-11 gap-2" onClick={handleNativeShare}>
                        <Send className="size-4" aria-hidden="true" />
                        More options
                    </Button>
                ) : null}

                <div className="space-y-2">
                    <Label htmlFor="share-link">Link</Label>
                    <div className="flex gap-2">
                        <Input
                            id="share-link"
                            readOnly
                            value={shareUrl}
                            onFocus={(e) => e.target.select()}
                            className="h-11 font-mono text-sm"
                        />
                        <Button className="h-11 shrink-0 gap-2" onClick={handleCopy} aria-live="polite">
                            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                            {copied ? 'Copied' : 'Copy'}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
