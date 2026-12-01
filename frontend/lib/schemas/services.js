import { z } from 'zod';

const startOfToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
};

/** Marketplace order, step 1 (the brief). Price and tier never come from this form. */
export const serviceOrderSchema = z.object({
    name: z.string().trim().min(2, 'Enter your name.').max(150, 'Keep your name under 150 characters.'),
    email: z.string().trim().email('Enter a valid email address.'),
    deadline: z
        .date()
        .optional()
        .refine((d) => !d || d >= startOfToday(), 'Pick today or a later date.'),
    requirements: z
        .string()
        .trim()
        .min(10, 'Add a sentence or two about what you need.')
        .max(5000, 'Keep it under 5,000 characters. You can share files after ordering.'),
});

/** Date → "YYYY-MM-DD" in local time (what the checkout endpoint expects). */
export function toIsoDate(date) {
    if (!date) return undefined;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
