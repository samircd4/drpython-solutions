import { z } from 'zod';

/** Dollars typed in the UI → integer cents for billing endpoints (CLAUDE.md: money is cents). */
export const toCents = (dollars) => Math.round(Number(dollars) * 100);
export const formatCents = (cents) =>
    `$${((Number(cents) || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const dollars = z.coerce
    .number({ message: 'Enter an amount.' })
    .positive('Enter an amount above $0.')
    .max(1_000_000, 'Keep it under $1,000,000.')
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Use at most 2 decimals.');

/** One invoice line. `price` is per unit, in dollars. */
export const invoiceItemSchema = z.object({
    description: z.string().trim().min(1, 'Describe the work.').max(255, 'Keep it under 255 characters.'),
    quantity: z.coerce.number({ message: 'Enter a quantity.' }).int('Use a whole number.').min(1, 'At least 1.').max(10_000),
    price: dollars,
});

/** Create-invoice dialog. Totals are summed on the server from the items it stores. */
export const invoiceSchema = z.object({
    project: z.string().min(1, 'Pick a project.'),
    due_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date.')
        .or(z.literal('')),
    notes: z.string().trim().max(2000, 'Keep notes under 2,000 characters.'),
    items: z.array(invoiceItemSchema).min(1, 'Add at least one line item.'),
});

export const emptyInvoiceItem = { description: '', quantity: 1, price: '' };

/** Form item → POST /admin/invoices/{id}/items/ body. */
export const itemToPayload = ({ description, quantity, price }) => ({
    description: description.trim(),
    quantity: Number(quantity),
    unit_amount_cents: toCents(price),
});

/** Form values → POST /admin/invoices/ body (items are posted separately). */
export const invoiceToPayload = ({ project, due_date, notes }) => ({
    project,
    currency: 'usd',
    due_date: due_date || null,
    notes: notes.trim(),
});
