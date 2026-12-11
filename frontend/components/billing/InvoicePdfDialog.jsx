'use client';

import { useRef } from 'react';
import { Download, Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/admin/PageState';
import { useInvoicePdf } from '@/hooks/useInvoicePdf';

/**
 * Preview an invoice PDF (made on the server) with Download and Print.
 * `invoice`: `{ id, number }` or null (closed). `scope`: 'client' | 'admin'.
 */
export default function InvoicePdfDialog({ invoice, scope = 'client', onOpenChange }) {
    const open = Boolean(invoice);
    const pdf = useInvoicePdf(scope, invoice?.id ?? null, open);
    const frame = useRef(null);
    const label = invoice?.number || (invoice ? `#${invoice.id}` : '');
    const filename = `invoice-${invoice?.number || invoice?.id}.pdf`;

    const print = () => {
        const win = frame.current?.contentWindow;
        try {
            win.focus();
            win.print();
        } catch {
            // Some browsers (mobile, or a PDF viewer that blocks scripting) can't print an iframe:
            // open the PDF on its own, where the browser's viewer has a print button.
            window.open(pdf.url, '_blank', 'noopener');
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[95dvh] flex-col gap-4 sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Invoice {label}</DialogTitle>
                    <DialogDescription>A PDF copy of this invoice. Download it or print it.</DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-muted">
                    {pdf.isError ? (
                        <div className="p-4">
                            <ErrorState title="Could not load the PDF" error={pdf.error} onRetry={pdf.refetch} />
                        </div>
                    ) : pdf.url ? (
                        <iframe
                            ref={frame}
                            src={pdf.url}
                            title={`Invoice ${label} PDF`}
                            className="h-[70dvh] w-full"
                        />
                    ) : (
                        <div className="flex h-[70dvh] flex-col gap-3 p-6" aria-busy="true">
                            <span className="sr-only">Loading the PDF…</span>
                            <Skeleton className="h-8 w-1/3" />
                            <Skeleton className="h-4 w-1/2" />
                            <Skeleton className="mt-4 h-40 w-full" />
                            <Skeleton className="h-4 w-1/4 self-end" />
                        </div>
                    )}
                </div>

                <DialogFooter className="gap-2">
                    <Button variant="outline" asChild={Boolean(pdf.url)} disabled={!pdf.url}>
                        {pdf.url ? (
                            <a href={pdf.url} download={filename}>
                                <Download /> Download
                            </a>
                        ) : (
                            <span>
                                <Download /> Download
                            </span>
                        )}
                    </Button>
                    <Button onClick={print} disabled={!pdf.url}>
                        {pdf.url ? <Printer /> : <Loader2 className="animate-spin" />} Print
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
