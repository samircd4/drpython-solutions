import { z } from 'zod';

/** Sign in. The OTP is only checked once the server has asked for it (requires_otp). */
export const loginSchema = z.object({
    username: z.string().trim().min(1, 'Enter your username.'),
    password: z.string().min(1, 'Enter your password.'),
    otp: z.string().trim().optional(),
});

export const otpSchema = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app.');

/** Sign up. Same required fields as before; Django's username rules mirrored for early feedback. */
export const registerSchema = z.object({
    first_name: z.string().trim().min(1, 'Enter your first name.').max(150, 'Keep it under 150 characters.'),
    last_name: z.string().trim().min(1, 'Enter your last name.').max(150, 'Keep it under 150 characters.'),
    username: z
        .string()
        .trim()
        .min(3, 'Use at least 3 characters.')
        .max(150, 'Keep it under 150 characters.')
        .regex(/^[\w.@+-]+$/, 'Use letters, numbers and . @ + - _ only.'),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.').max(128, 'Keep it under 128 characters.'),
    company_name: z.string().trim().max(200, 'Keep it under 200 characters.').optional().or(z.literal('')),
    country: z.string().trim().max(100, 'Keep it under 100 characters.').optional().or(z.literal('')),
});

/** Where to go after signing in: staff to the admin (or `from` inside it), everyone else to the dashboard. */
export function postLoginPath(user, from) {
    if (user?.is_staff) return from && from.startsWith('/admin') ? from : '/admin';
    return '/dashboard';
}
