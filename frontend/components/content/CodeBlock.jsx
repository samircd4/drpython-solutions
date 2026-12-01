'use client';

import { isValidElement, useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Fenced code block with its language and a copy button. */
export default function CodeBlock({ children }) {
    const preRef = useRef(null);
    const [copied, setCopied] = useState(false);

    const codeClass = isValidElement(children) ? children.props?.className ?? '' : '';
    const language = /language-([\w+-]+)/.exec(codeClass)?.[1];

    useEffect(() => {
        if (!copied) return undefined;
        const t = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(t);
    }, [copied]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(preRef.current?.textContent ?? '');
            setCopied(true);
        } catch {
            /* clipboard blocked: the code is still selectable */
        }
    };

    return (
        <div className="mb-6 overflow-hidden rounded-xl border border-border bg-muted">
            <div className="flex items-center justify-between border-b border-border px-4 py-1.5">
                <span className="font-mono text-xs text-muted-foreground">{language || 'code'}</span>
                <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" onClick={copy} aria-live="polite">
                    {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                    {copied ? 'Copied' : 'Copy'}
                </Button>
            </div>
            <pre
                ref={preRef}
                className="overflow-x-auto p-4 font-mono text-sm leading-relaxed text-foreground [&_code]:bg-transparent [&_code]:p-0"
            >
                {children}
            </pre>
        </div>
    );
}
