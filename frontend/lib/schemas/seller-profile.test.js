import { describe, expect, it } from 'vitest';
import {
    SELLER_PROFILE_FIELDS,
    adminSellerDefaults,
    adminSellerSchema,
    changedFields,
    sellerProfileDefaults,
    sellerProfileSchema,
    toSlug,
    visibilityMessage,
} from './seller-profile';

const valid = {
    display_name: 'Ada',
    title_headline: 'Scrapers and ETL',
    bio: 'I build pipelines.',
    slug: 'ada-lovelace',
    skills: ['Python', 'Scrapy'],
    languages: [{ name: 'English', level: 'native' }],
    is_public: true,
};
const errorFor = (schema, values, path) =>
    schema.safeParse(values).error?.issues.find((i) => i.path.join('.') === path)?.message;

describe('sellerProfileSchema', () => {
    it('accepts a complete profile', () => {
        expect(sellerProfileSchema.safeParse(valid).success).toBe(true);
    });

    it.each([
        ['ab', /3–60/],
        ['-ada', /single hyphens/],
        ['ada--l', /single hyphens/],
        ['ada_l', /single hyphens/],
        ['admin', /reserved/],
        ['sellers', /reserved/],
    ])('rejects the slug %s', (slug, message) => {
        expect(errorFor(sellerProfileSchema, { ...valid, slug }, 'slug')).toMatch(message);
    });

    it('caps skills at 15 and 40 characters each', () => {
        const many = Array.from({ length: 16 }, (_, i) => `Skill ${i}`);
        expect(errorFor(sellerProfileSchema, { ...valid, skills: many }, 'skills')).toMatch(/at most 15/);
        expect(errorFor(sellerProfileSchema, { ...valid, skills: ['x'.repeat(41)] }, 'skills.0')).toMatch(/under 40/);
    });

    it('rejects duplicate languages, unknown levels and a bio over 3000 characters', () => {
        const dupes = [{ name: 'English', level: 'native' }, { name: 'english ', level: 'basic' }];
        expect(errorFor(sellerProfileSchema, { ...valid, languages: dupes }, 'languages')).toMatch(/only be listed once/);
        expect(errorFor(sellerProfileSchema, { ...valid, languages: [{ name: 'French', level: 'pro' }] }, 'languages.0.level')).toBe('Pick a level.');
        expect(errorFor(sellerProfileSchema, { ...valid, bio: 'x'.repeat(3001) }, 'bio')).toMatch(/3000/);
    });
});

describe('adminSellerSchema', () => {
    const admin = { ...adminSellerDefaults({ ...valid, seller_level: 'Level 2 Seller', status: 'active', hourly_rate: '45.00' }) };

    it('takes the staff-only fields', () => {
        expect(adminSellerSchema.safeParse(admin).success).toBe(true);
        expect(admin.hidden_by_staff).toBe(false);
        expect(admin).not.toHaveProperty('is_public');
    });

    it('checks the hourly rate and status', () => {
        expect(errorFor(adminSellerSchema, { ...admin, hourly_rate: '-5' }, 'hourly_rate')).toMatch(/like 45/);
        expect(errorFor(adminSellerSchema, { ...admin, hourly_rate: '4.555' }, 'hourly_rate')).toMatch(/like 45/);
        expect(errorFor(adminSellerSchema, { ...admin, status: 'banned' }, 'status')).toBe('Pick a status.');
    });
});

describe('helpers', () => {
    it('turns typed text into a slug', () => {
        expect(toSlug('Ada Lovelace!')).toBe('ada-lovelace-');
        expect(toSlug('A  B__C')).toBe('a-b-c');
        expect(toSlug('x'.repeat(80))).toHaveLength(60);
    });

    it('fills defaults from a sparse profile', () => {
        expect(sellerProfileDefaults({ slug: null, skills: null })).toEqual({
            display_name: '', title_headline: '', bio: '', slug: '', skills: [], languages: [], is_public: false,
        });
    });

    it('sends only changed fields, comparing lists by value', () => {
        const before = sellerProfileDefaults(valid);
        const after = { ...before, skills: ['Python', 'Scrapy'], bio: 'New bio', languages: [{ name: 'English', level: 'fluent' }] };
        expect(changedFields(after, before, SELLER_PROFILE_FIELDS)).toEqual({
            bio: 'New bio',
            languages: [{ name: 'English', level: 'fluent' }],
        });
    });

    it.each([
        [{ is_visible: true }, 'live', false],
        [{ is_visible: false, hidden_reason: 'not_public' }, 'private', true],
        [{ is_visible: false, hidden_reason: 'no_slug' }, 'private', true],
        [{ is_visible: false, hidden_reason: 'hidden_by_staff' }, 'blocked', false],
        [{ is_visible: false, hidden_reason: 'status_pending' }, 'blocked', false],
        [{ is_visible: false, hidden_reason: 'account_inactive' }, 'blocked', false],
    ])('explains visibility %o', (profile, tone, fixable) => {
        expect(visibilityMessage(profile)).toMatchObject({ tone, fixable });
    });

    it('names the account status in the message', () => {
        expect(visibilityMessage({ is_visible: false, hidden_reason: 'status_pending' }).title).toBe('Seller account pending review');
    });
});
