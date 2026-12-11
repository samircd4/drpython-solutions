import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const pdf = () => Promise.resolve(new Response('%PDF-1.4 test', { status: 200, headers: { 'Content-Type': 'application/pdf' } }));

describe('api: invoice PDFs', () => {
    beforeEach(() => {
        global.fetch = vi.fn(pdf);
        localStorage.clear();
        localStorage.setItem('access_token', 'a.b.c');
    });
    afterEach(() => vi.restoreAllMocks());

    const lastCall = () => {
        const [url, init] = global.fetch.mock.calls.at(-1);
        return { url: String(url), init };
    };

    it('fetches the client PDF as a Blob with the Bearer header and no token in the URL', async () => {
        const blob = await api.getClientInvoicePdf(42);
        expect(blob).toBeInstanceOf(Blob);
        expect(await blob.text()).toBe('%PDF-1.4 test');
        const { url, init } = lastCall();
        expect(url).toMatch(/\/client\/invoices\/42\/pdf\/$/);
        expect(url).not.toContain('token=');
        expect(init.headers.Authorization).toBe('Bearer a.b.c');
    });

    it('fetches the admin PDF from the admin route', async () => {
        await api.getAdminInvoicePdf(7);
        expect(lastCall().url).toMatch(/\/admin\/invoices\/7\/pdf\/$/);
    });
});
