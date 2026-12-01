// Server-side check behind the /admin/* guard in proxy.js (risk R3).
// The admin_session cookie holds the access JWT. It is never trusted on its own:
// the API validates it (signature, expiry, active user) and says whether the user is staff.

/** Base URL for server-to-API calls. Inside Docker this is the compose service, not localhost. */
export function serverApiBaseUrl(env = process.env) {
    const base = env.API_INTERNAL_URL || env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
    return base.replace(/\/$/, '');
}

const looksLikeJwt = (token) => typeof token === 'string' && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token);

/**
 * Ask the API who owns `token`.
 * Returns 'staff' (let them in), 'not-staff' (signed in, but not an admin) or 'signed-out'
 * (no token, bad token, expired, or the API couldn't be reached: the guard fails closed).
 */
export async function checkAdminSession(token, { fetchImpl = fetch, baseUrl = serverApiBaseUrl(), timeoutMs = 3000 } = {}) {
    if (!looksLikeJwt(token)) return 'signed-out';
    try {
        const res = await fetchImpl(`${baseUrl}/auth/me/`, {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
                // Internal hop is plain HTTP; this stops SECURE_SSL_REDIRECT from bouncing it.
                'X-Forwarded-Proto': 'https',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return 'signed-out';
        const me = await res.json();
        return me?.is_staff === true ? 'staff' : 'not-staff';
    } catch {
        return 'signed-out';
    }
}
