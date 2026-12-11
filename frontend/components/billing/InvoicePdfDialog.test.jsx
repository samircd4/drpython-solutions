import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import InvoicePdfDialog from './InvoicePdfDialog';

vi.mock('@/lib/api', () => ({ api: { getClientInvoicePdf: vi.fn(), getAdminInvoicePdf: vi.fn() } }));

function setup(props) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={qc}>
            <InvoicePdfDialog onOpenChange={vi.fn()} {...props} />
        </QueryClientProvider>,
    );
}

describe('InvoicePdfDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        URL.createObjectURL = vi.fn(() => 'blob:invoice-1');
        URL.revokeObjectURL = vi.fn();
        const pdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
        api.getClientInvoicePdf.mockResolvedValue(pdf);
        api.getAdminInvoicePdf.mockResolvedValue(pdf);
    });

    it('fetches the client PDF and offers a preview and a download', async () => {
        setup({ invoice: { id: 7, number: 'INV-0007' }, scope: 'client' });
        expect(screen.getByRole('dialog', { name: 'Invoice INV-0007' })).toBeInTheDocument();
        const frame = await screen.findByTitle('Invoice INV-0007 PDF');
        expect(frame).toHaveAttribute('src', 'blob:invoice-1');
        expect(api.getClientInvoicePdf).toHaveBeenCalledWith(7);
        expect(api.getAdminInvoicePdf).not.toHaveBeenCalled();
        const download = screen.getByRole('link', { name: /download/i });
        expect(download).toHaveAttribute('href', 'blob:invoice-1');
        expect(download).toHaveAttribute('download', 'invoice-INV-0007.pdf');
        expect(screen.getByRole('button', { name: /print/i })).toBeEnabled();
    });

    it('uses the admin endpoint for staff', async () => {
        setup({ invoice: { id: 9, number: 'INV-0009' }, scope: 'admin' });
        await waitFor(() => expect(api.getAdminInvoicePdf).toHaveBeenCalledWith(9));
    });

    it('fetches nothing while closed', () => {
        setup({ invoice: null });
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(api.getClientInvoicePdf).not.toHaveBeenCalled();
    });

    it('shows an error with a retry', async () => {
        api.getClientInvoicePdf.mockRejectedValueOnce(Object.assign(new Error('Not found.'), { status: 404 }));
        setup({ invoice: { id: 7, number: 'INV-0007' } });
        expect(await screen.findByText('Could not load the PDF')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /try again|retry/i }));
        await waitFor(() => expect(api.getClientInvoicePdf).toHaveBeenCalledTimes(2));
    });
});
