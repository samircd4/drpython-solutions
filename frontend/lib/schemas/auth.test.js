import { describe, expect, it } from 'vitest';
import { PASSWORD_RULES, registerSchema } from './auth';

const met = (pw) => PASSWORD_RULES.filter((r) => r.test(pw)).map((r) => r.id);
const base = { first_name: 'Ada', last_name: 'Lovelace', username: 'ada', email: 'ada@example.com', company_name: '', country: '' };

describe('password rules', () => {
    it('checks length, capital, small letter, number and symbol separately', () => {
        expect(met('')).toEqual([]);
        expect(met('abcdefgh')).toEqual(['length', 'lower']);
        expect(met('ABCDEFGH')).toEqual(['length', 'upper']);
        expect(met('12345678')).toEqual(['length', 'number']);
        expect(met('aA1!')).toEqual(['upper', 'lower', 'number', 'symbol']);
        expect(met('Pass word1')).toEqual(['length', 'upper', 'lower', 'number']); // a space is not a symbol
        expect(met('Secure#2026')).toEqual(['length', 'upper', 'lower', 'number', 'symbol']);
    });

    it('accepts only a password that meets every rule and matches the confirmation', () => {
        const ok = (password, confirm_password = password) => registerSchema.safeParse({ ...base, password, confirm_password }).success;
        expect(ok('Secure#2026')).toBe(true);
        expect(ok('secure#2026')).toBe(false); // no capital
        expect(ok('SECURE#2026')).toBe(false); // no small letter
        expect(ok('Secure2026')).toBe(false); // no symbol
        expect(ok('Secure#2026', 'Secure#2025')).toBe(false); // mismatch
    });

    it('reports a mismatch on the confirm field', () => {
        const r = registerSchema.safeParse({ ...base, password: 'Secure#2026', confirm_password: 'nope' });
        expect(r.error.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['confirm_password', "Passwords don't match."]]);
    });
});
