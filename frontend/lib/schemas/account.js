import { z } from 'zod';
import { PASSWORD_RULES } from './auth';

/** Account settings › Personal info. Mirrors UserUpdateSerializer (Django's username rules). */
export const profileSchema = z.object({
    first_name: z.string().trim().max(150, 'Keep it under 150 characters.'),
    last_name: z.string().trim().max(150, 'Keep it under 150 characters.'),
    username: z
        .string()
        .trim()
        .min(3, 'Use at least 3 characters.')
        .max(150, 'Keep it under 150 characters.')
        .regex(/^[\w.@+-]+$/, 'Use letters, numbers and . @ + - _ only.'),
    email: z.string().trim().email('Enter a valid email address.'),
});

export const PROFILE_FIELDS = ['first_name', 'last_name', 'username', 'email'];

/** The user's current values as form defaults. */
export function profileDefaults(user) {
    return {
        first_name: user?.first_name ?? '',
        last_name: user?.last_name ?? '',
        username: user?.username ?? '',
        email: user?.email ?? '',
    };
}

/** Only the fields that differ from `user`, so a save never rewrites what didn't change. */
export function changedProfileFields(values, user) {
    const changes = {};
    for (const key of PROFILE_FIELDS) {
        if (values[key] !== (user?.[key] ?? '')) changes[key] = values[key];
    }
    return changes;
}

/**
 * Change (or, for a guest-checkout account with no password yet, set) the password.
 * The rules are the sign-up rules; the server checks them again.
 */
export function passwordChangeSchema({ hasPassword }) {
    return z
        .object({
            old_password: hasPassword ? z.string().min(1, 'Enter your current password.') : z.string().optional(),
            new_password: z
                .string()
                .max(128, 'Keep it under 128 characters.')
                .refine((v) => PASSWORD_RULES.every((r) => r.test(v)), 'Your password needs everything in the list below.'),
            confirm_password: z.string().min(1, 'Type your new password again.'),
        })
        .refine((v) => v.new_password === v.confirm_password, {
            message: "Passwords don't match.",
            path: ['confirm_password'],
        });
}

export const PASSWORD_FIELDS = ['old_password', 'new_password', 'confirm_password'];

/** Browser and OS from a user agent, for the sessions list. */
export function describeUserAgent(ua) {
    if (!ua) return { browser: 'Unknown browser', os: 'unknown device' };
    // Order matters: Edge and Opera also say "Chrome", Chrome also says "Safari".
    const browser =
        (/Edg\//.test(ua) && 'Edge') ||
        (/OPR\/|Opera/.test(ua) && 'Opera') ||
        (/Firefox\//.test(ua) && 'Firefox') ||
        (/Chrome\//.test(ua) && 'Chrome') ||
        (/Safari\//.test(ua) && 'Safari') ||
        'Unknown browser';
    const os =
        (/iPhone|iPad|iOS/.test(ua) && 'iOS') ||
        (/Android/.test(ua) && 'Android') ||
        (/Windows/.test(ua) && 'Windows') ||
        (/Mac OS X|Macintosh/.test(ua) && 'macOS') ||
        (/Linux/.test(ua) && 'Linux') ||
        'unknown device';
    return { browser, os, mobile: /Mobi|iPhone|Android/.test(ua) };
}
