import { z } from 'zod';

/** Sign in. The OTP is only checked once the server has asked for it (requires_otp). */
export const loginSchema = z.object({
    username: z.string().trim().min(1, 'Enter your email or username.'),
    password: z.string().min(1, 'Enter your password.'),
    otp: z.string().trim().optional(),
});

export const otpSchema = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app.');

/**
 * Sign-up password rules. One list drives both validation and the live checklist
 * under the password field (components/auth/PasswordChecklist.jsx).
 */
export const PASSWORD_RULES = [
    { id: 'length', label: 'At least 8 characters', test: (v) => v.length >= 8 },
    { id: 'upper', label: 'One capital letter', test: (v) => /[A-Z]/.test(v) },
    { id: 'lower', label: 'One small letter', test: (v) => /[a-z]/.test(v) },
    { id: 'number', label: 'One number', test: (v) => /\d/.test(v) },
    { id: 'symbol', label: 'One symbol', test: (v) => /[^A-Za-z0-9\s]/.test(v) },
];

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
    password: z
        .string()
        .max(128, 'Keep it under 128 characters.')
        .refine((v) => PASSWORD_RULES.every((r) => r.test(v)), 'Your password needs everything in the list below.'),
    confirm_password: z.string().min(1, 'Type your password again.'),
    company_name: z.string().trim().max(200, 'Keep it under 200 characters.').optional().or(z.literal('')),
    country: z.string().trim().max(100, 'Keep it under 100 characters.').optional().or(z.literal('')),
}).refine((v) => v.password === v.confirm_password, {
    message: "Passwords don't match.",
    path: ['confirm_password'],
});

/**
 * `from` if it is a path on this site (no other origin, no `//host`, no backslash tricks),
 * otherwise null. Guards every "come back here after signing in" link against open redirects.
 */
export function safeReturnPath(from) {
    if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return null;
    // A backslash, whitespace or control character can turn "/\evil.com" into another host.
    if (/[\\\s\u0000-\u001f]/.test(from)) return null;
    return from;
}

/** `/login?from=<path>`: the sign-in page, coming back to `path` afterwards. */
export function loginHref(path) {
    const safe = safeReturnPath(path);
    return safe ? `/login?from=${encodeURIComponent(safe)}` : '/login';
}

/**
 * Where to go after signing in: staff to the admin (or `from` inside it); clients and sellers
 * to `from` when it is a safe path outside the admin, otherwise the dashboard.
 */
export function postLoginPath(user, from) {
    const safe = safeReturnPath(from);
    if (user?.is_staff) return safe && safe.startsWith('/admin') ? safe : '/admin';
    if (safe && !safe.startsWith('/admin') && !safe.startsWith('/login')) return safe;
    return '/dashboard';
}
