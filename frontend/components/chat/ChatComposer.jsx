'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { FileText, Image as ImageIcon, Paperclip, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
    ATTACHMENT_ACCEPT,
    formatBytes,
    isImageName,
    validateAttachment,
} from '@/lib/chat-attachments';

/**
 * Message box for the chat widget and the admin inbox: text (Enter sends,
 * Shift+Enter adds a line) and optionally one attachment per message.
 *
 * `attach`: 'on' shows the file picker, 'signin' links to sign-in (anonymous
 * widget visitors), 'off' hides it. Defaults from the older `canAttach` flag.
 *
 * `onSend({ text, file })` returns true when the message was handed off, so
 * the picked file can be cleared. The text itself is controlled by the parent
 * (it also drives the typing indicator).
 */
export default function ChatComposer({
    value,
    onChange,
    onSend,
    disabled = false,
    canAttach = false,
    attach = canAttach ? 'on' : 'signin',
    sending = false,
    inputId = 'chatbot-message-input',
    placeholder = 'Write a message…',
}) {
    const fileInputRef = useRef(null);
    const [file, setFile] = useState(null);
    const [fileError, setFileError] = useState(null);

    const pick = (picked) => {
        if (!picked) return;
        const error = validateAttachment(picked);
        if (error) {
            setFile(null);
            setFileError(error);
            return;
        }
        setFileError(null);
        setFile(picked);
    };

    const clearFile = () => {
        setFile(null);
        setFileError(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const canSend = !disabled && !sending && (value.trim().length > 0 || Boolean(file));

    const submit = async (e) => {
        e?.preventDefault();
        if (!canSend) return;
        const ok = await onSend({ text: value.trim(), file });
        if (ok !== false) clearFile();
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
        }
    };

    const handlePaste = (e) => {
        if (attach !== 'on') return;
        const pasted = e.clipboardData?.files?.[0];
        if (pasted) {
            e.preventDefault();
            pick(pasted);
        }
    };

    return (
        <form onSubmit={submit} className="shrink-0 border-t border-border bg-card p-3">
            {file && (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2">
                    {isImageName(file.name) ? (
                        <ImageIcon className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                    ) : (
                        <FileText className="size-4 shrink-0 text-brand-ink" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">{file.name}</span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatBytes(file.size)}</span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0"
                        onClick={clearFile}
                        aria-label={`Remove ${file.name}`}
                    >
                        <X className="size-4" />
                    </Button>
                </div>
            )}
            {fileError && (
                <p role="alert" className="mb-2 text-xs text-destructive">
                    {fileError}
                </p>
            )}

            <div className="flex items-end gap-2">
                {attach === 'on' && (
                    <>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept={ATTACHMENT_ACCEPT}
                            className="sr-only"
                            tabIndex={-1}
                            aria-hidden="true"
                            data-testid="chat-file-input"
                            onChange={(e) => pick(e.target.files?.[0])}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-11 shrink-0 text-muted-foreground hover:text-foreground"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={disabled || sending}
                            aria-label="Attach a file"
                            title="Attach a file (images, PDF, DOCX, XLSX, CSV, TXT, ZIP · max 10 MB)"
                        >
                            <Paperclip className="size-5" />
                        </Button>
                    </>
                )}
                {attach === 'signin' && (
                    <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="size-11 shrink-0 text-muted-foreground hover:text-foreground"
                    >
                        <Link href="/admin/login" aria-label="Sign in to send files" title="Sign in to send files">
                            <Paperclip className="size-5" />
                        </Link>
                    </Button>
                )}

                <label htmlFor={inputId} className="sr-only">
                    Message
                </label>
                <Textarea
                    id={inputId}
                    rows={1}
                    value={value}
                    onChange={onChange}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    disabled={disabled}
                    maxLength={5000}
                    placeholder={disabled ? 'Connecting…' : placeholder}
                    className="max-h-32 min-h-11 resize-none bg-background py-2.5 text-sm md:text-sm"
                />

                <Button
                    type="submit"
                    size="icon"
                    className="size-11 shrink-0"
                    disabled={!canSend}
                    aria-label="Send message"
                >
                    <Send className="size-4" />
                </Button>
            </div>
            <p className="mt-1.5 hidden text-xs text-muted-foreground sm:block">
                Enter to send · Shift+Enter for a new line
            </p>
        </form>
    );
}
