import { z } from 'zod';

/** /contact form. Limits match the Lead model (client_name 255, title derived from the name). */
export const contactSchema = z.object({
    name: z.string().trim().min(2, 'Enter your name.').max(200, 'Keep your name under 200 characters.'),
    email: z.string().trim().email('Enter a valid email address.'),
    message: z
        .string()
        .trim()
        .min(10, 'Add a sentence or two so we can reply properly.')
        .max(5000, 'Keep it under 5,000 characters.'),
});

/** Form values → POST /public/leads/ body. */
export function contactToLead({ name, email, message }) {
    return {
        client_name: name.trim(),
        client_email: email.trim(),
        title: `Website contact form: ${name.trim()}`.slice(0, 255),
        description: message.trim(),
    };
}

/** DRF field names on the lead → form field names. */
export const LEAD_FIELD_MAP = { client_name: 'name', client_email: 'email', description: 'message' };
