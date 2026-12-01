import { z } from 'zod';

/** Home page "describe your task" box; the text pre-fills /start-project. */
export const projectBriefSchema = z.object({
    brief: z
        .string()
        .trim()
        .min(15, 'Add a sentence or two about what you do by hand today.')
        .max(2000, 'Keep it under 2,000 characters. You can add detail on the next page.'),
});
