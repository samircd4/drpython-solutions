import { describe, expect, it } from 'vitest';
import {
    formatCents,
    invoiceSchema,
    invoiceToPayload,
    itemToPayload,
    sellerInvoiceSchema,
    sellerInvoiceToPayload,
    sellerProposalSchema,
    toCents,
} from './billing';

const valid = {
    project: 'PRJ-001',
    due_date: '2026-12-31',
    notes: '',
    items: [{ description: 'Scraper', quantity: '2', price: '150.50' }],
};

describe('billing schema', () => {
    it('accepts a valid invoice and coerces numbers', () => {
        const r = invoiceSchema.safeParse(valid);
        expect(r.success).toBe(true);
        expect(r.data.items[0]).toEqual({ description: 'Scraper', quantity: 2, price: 150.5 });
    });

    it('rejects missing project, bad items and no items', () => {
        const r = invoiceSchema.safeParse({
            ...valid,
            project: '',
            items: [{ description: '', quantity: '0', price: '1.234' }],
        });
        const msgs = r.error.issues.map((i) => i.message);
        expect(msgs).toEqual(
            expect.arrayContaining(['Pick a project.', 'Describe the work.', 'At least 1.', 'Use at most 2 decimals.']),
        );
        expect(invoiceSchema.safeParse({ ...valid, items: [] }).error.issues[0].message).toBe('Add at least one line item.');
    });

    it('allows no due date', () => {
        expect(invoiceSchema.safeParse({ ...valid, due_date: '' }).success).toBe(true);
    });

    it('converts dollars to integer cents', () => {
        expect(toCents(150.5)).toBe(15050);
        expect(toCents('0.29')).toBe(29); // 0.29 * 100 is 28.999… in floating point
        expect(itemToPayload({ description: ' Fix ', quantity: 3, price: 19.99 })).toEqual({
            description: 'Fix',
            quantity: 3,
            unit_amount_cents: 1999,
        });
        expect(invoiceToPayload({ project: 'PRJ-1', due_date: '', notes: ' hi ' })).toEqual({
            project: 'PRJ-1',
            currency: 'usd',
            due_date: null,
            notes: 'hi',
        });
        expect(formatCents(123456)).toBe('$1,234.56');
    });
});

describe('seller invoice and proposal', () => {
    const invoice = { due_date: '', notes: ' Net 15 ', items: [{ description: ' Delivery ', quantity: '2', price: '19.99' }] };

    it('validates like the admin invoice, without a project', () => {
        expect(sellerInvoiceSchema.safeParse(invoice).success).toBe(true);
        expect(sellerInvoiceSchema.safeParse({ ...invoice, items: [{ description: 'x', quantity: 1, price: '0' }] }).success).toBe(false);
    });

    it('sends dollars as strings and leaves out an empty due date', () => {
        expect(sellerInvoiceToPayload(invoice)).toEqual({
            items: [{ description: 'Delivery', quantity: 2, unit_amount: '19.99' }],
            notes: 'Net 15',
        });
        expect(sellerInvoiceToPayload({ ...invoice, due_date: '2027-01-15' }).due_date).toBe('2027-01-15');
    });

    it('needs a title and a message; the budget is optional with at most 2 decimals', () => {
        const ok = { title: 'Proposal', body_md: 'Scope', amount: '' };
        expect(sellerProposalSchema.safeParse(ok).success).toBe(true);
        expect(sellerProposalSchema.safeParse({ ...ok, amount: '10.555' }).success).toBe(false);
        expect(sellerProposalSchema.safeParse({ ...ok, body_md: '  ' }).success).toBe(false);
    });
});
