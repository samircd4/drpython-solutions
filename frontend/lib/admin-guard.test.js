import { describe, expect, it, vi } from 'vitest';
import { checkAdminSession, serverApiBaseUrl } from './admin-guard';

const JWT = 'aaa.bbb.ccc';
const reply = (status, body = {}) => vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });

describe('serverApiBaseUrl', () => {
    it('prefers the internal URL, then the public one, then localhost', () => {
        expect(serverApiBaseUrl({ API_INTERNAL_URL: 'http://drpython-api:8000/', NEXT_PUBLIC_API_BASE_URL: 'https://x' })).toBe('http://drpython-api:8000');
        expect(serverApiBaseUrl({ NEXT_PUBLIC_API_BASE_URL: 'https://api.example.com/' })).toBe('https://api.example.com');
        expect(serverApiBaseUrl({})).toBe('http://localhost:8000');
    });
});

describe('checkAdminSession', () => {
    it('lets staff in after asking /auth/me/ with the token', async () => {
        const fetchImpl = reply(200, { is_staff: true });
        await expect(checkAdminSession(JWT, { fetchImpl, baseUrl: 'http://api' })).resolves.toBe('staff');
        const [url, init] = fetchImpl.mock.calls[0];
        expect(url).toBe('http://api/auth/me/');
        expect(init.headers.Authorization).toBe(`Bearer ${JWT}`);
    });

    it('reports signed-in non-staff users', async () => {
        await expect(checkAdminSession(JWT, { fetchImpl: reply(200, { is_staff: false }), baseUrl: 'http://api' })).resolves.toBe('not-staff');
        await expect(checkAdminSession(JWT, { fetchImpl: reply(200, { is_staff: 'true' }), baseUrl: 'http://api' })).resolves.toBe('not-staff');
    });

    it('treats a rejected or expired token as signed out', async () => {
        await expect(checkAdminSession(JWT, { fetchImpl: reply(401), baseUrl: 'http://api' })).resolves.toBe('signed-out');
    });

    it('fails closed when the API cannot be reached', async () => {
        const fetchImpl = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
        await expect(checkAdminSession(JWT, { fetchImpl, baseUrl: 'http://api' })).resolves.toBe('signed-out');
    });

    it('does not call the API for a missing or malformed cookie', async () => {
        const fetchImpl = vi.fn();
        for (const token of [undefined, '', 'mock-admin', 'yes', 'a.b', 'a.b.c.d', 'a b.c.d']) {
            await expect(checkAdminSession(token, { fetchImpl, baseUrl: 'http://api' })).resolves.toBe('signed-out');
        }
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});
