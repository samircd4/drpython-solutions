import { z } from 'zod';

export const SUPPORT_REASON_MAX = 500;

/** Asking Dr Python Support to join a client↔seller conversation (POST …/chat/threads/{id}/support-request/). */
export const supportRequestSchema = z.object({
    reason: z
        .string()
        .trim()
        .max(SUPPORT_REASON_MAX, `Keep it under ${SUPPORT_REASON_MAX} characters.`)
        .optional()
        .default(''),
});
