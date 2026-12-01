import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_HINT_SCRIPT, markSignedIn, markSignedOut } from './auth-hint';
import { api } from './api';

const hint = () => document.documentElement.getAttribute('data-auth');
const runHeadScript = () => new Function(AUTH_HINT_SCRIPT)();

describe('auth hint', () => {
    beforeEach(() => {
        localStorage.clear();
        markSignedOut();
    });
    afterEach(() => vi.restoreAllMocks());

    it('head script marks <html> only when a token is stored', () => {
        runHeadScript();
        expect(hint()).toBeNull();
        localStorage.setItem('access_token', 'a.b.c');
        runHeadScript();
        expect(hint()).toBe('in');
    });

    it('can be set and cleared', () => {
        markSignedIn();
        expect(hint()).toBe('in');
        markSignedOut();
        expect(hint()).toBeNull();
    });

    it('login sets it and logout clears it', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve(new Response(JSON.stringify({ access: 'a.b.c', refresh: 'r.s.t' }), { status: 200, headers: { 'Content-Type': 'application/json' } })),
        );
        await api.login('ada', 'Secret#2026');
        expect(hint()).toBe('in');
        await api.logout();
        expect(hint()).toBeNull();
    });
});
