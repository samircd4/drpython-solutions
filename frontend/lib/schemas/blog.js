import { z } from 'zod';

/** Blog comment or reply. Limits match BlogComment (author_name 100, author_email optional). */
export const commentSchema = z.object({
    author_name: z.string().trim().min(2, 'Enter your name.').max(100, 'Keep your name under 100 characters.'),
    author_email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address, or leave it empty.')]),
    content: z.string().trim().min(2, 'Write a comment first.').max(3000, 'Keep it under 3,000 characters.'),
});
