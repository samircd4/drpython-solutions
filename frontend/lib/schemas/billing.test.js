import { describe, expect, it } from 'vitest';
import { formatCents, invoiceSchema, invoiceToPayload, itemToPayload, toCents } from './billing';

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
