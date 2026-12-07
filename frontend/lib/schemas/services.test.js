import { describe, expect, it } from 'vitest';
import {
    emptyService,
    serviceErrorPaths,
    serviceSchema,
    toServiceFormValues,
    toServicePayload,
} from './services';

// What GET /admin/services/{id}/ returns (ServiceSerializer renames several fields).
const stored = {
    id: 'SVC-001',
    title: 'Scraper',
    category: 'Web Scraping',
    delivery: 'Up to 5 days',
    description: 'Short',
    longDescription: '## Long',
    features: ['Proxies', 'CSV'],
    badges: ['Pro'],
    faqs: [{ q: 'Q?', a: 'A.' }],
    roadmap: [{ step: 1, title: 'Scope', desc: '' }],
    tiers: {
        basic: { title: 'Starter', desc: 'Legacy keys', delivery: '3 days', price: '$1,299', revisions: 1, features: ['Proxies'] },
        premium: { name: 'Premium', description: 'New keys', delivery_time: '7 days', price: 499.5, revisions: 0, features: [] },
    },
    cover_image_url: 'https://cdn.test/c.png',
    gallery: ['https://cdn.test/1.png', 'blob:http://x/1'],
    is_published: false,
    is_featured: true,
};

const valid = () => {
    const v = structuredClone(emptyService);
    Object.assign(v, { title: 'T', category_name: 'Development', delivery_time: '5 days' });
    for (const k of ['basic', 'standard', 'premium']) Object.assign(v.tiers[k], { price: '100', delivery_time: '3 days' });
    return v;
};

describe('toServiceFormValues', () => {
    it('reads the renamed read fields, so editing no longer wipes them', () => {
        const v = toServiceFormValues(stored);
        expect(v.category_name).toBe('Web Scraping');
        expect(v.delivery_time).toBe('Up to 5 days');
        expect(v.long_description).toBe('## Long');
        expect(v.gallery).toEqual(['https://cdn.test/1.png']);
        expect(v.is_published).toBe(false);
    });

    it('normalises legacy tier keys and switches off missing tiers', () => {
        const { tiers } = toServiceFormValues(stored);
        expect(tiers.basic).toMatchObject({ enabled: true, name: 'Starter', description: 'Legacy keys', delivery_time: '3 days', price: '1299', revisions: '1' });
        expect(tiers.standard.enabled).toBe(false);
        expect(tiers.premium).toMatchObject({ enabled: true, price: '499.5', revisions: '0' });
    });

    it('reads revisions stored as text and asks for a number instead of saving "Unlimited" as 0', () => {
        const v = toServiceFormValues({
            ...stored,
            tiers: { basic: { name: 'B', price: 10, revisions: '2 Revisions' }, premium: { name: 'P', price: 30, revisions: 'Unlimited' } },
        });
        expect(v.tiers.basic.revisions).toBe('2');
        expect(v.tiers.premium).toMatchObject({ revisions: '', legacy_revisions: 'Unlimited' });
        const res = serviceSchema.safeParse({ ...v, tiers: { ...v.tiers, basic: { ...v.tiers.basic, delivery_time: '1 day' }, premium: { ...v.tiers.premium, delivery_time: '1 day' } } });
        expect(res.success).toBe(false);
        expect(res.error.issues.map((i) => i.message)).toContain('This package said “Unlimited”. Enter a number from 0 to 100.');
        const fixed = { ...v.tiers.premium, delivery_time: '1 day', revisions: '20' };
        expect(serviceSchema.safeParse({ ...v, tiers: { ...v.tiers, basic: { ...v.tiers.basic, delivery_time: '1 day' }, premium: fixed } }).success).toBe(true);
    });

    it('gives a fresh copy of the defaults for a new service', () => {
        const a = toServiceFormValues(null);
        a.tiers.basic.name = 'changed';
        expect(toServiceFormValues(null).tiers.basic.name).toBe('Basic');
    });
});

describe('serviceSchema', () => {
    it('accepts a complete service', () => {
        expect(serviceSchema.safeParse(valid()).success).toBe(true);
    });

    it('accepts images stored as site paths, which every older listing has', () => {
        const v = { ...valid(), cover_image_url: '/images/service-code.png', gallery: ['/media/services/gallery/a.png', 'https://cdn.example.com/b.png'] };
        expect(serviceSchema.safeParse(v).success).toBe(true);
    });

    it('refuses images that are not a URL or a site path, with an upload-again message', () => {
        for (const bad of ['//evil.test/x.png', 'blob:http://localhost/x', 'javascript:alert(1)', '/media/../x.png']) {
            const res = serviceSchema.safeParse({ ...valid(), cover_image_url: bad });
            expect(res.success, bad).toBe(false);
            expect(res.error.issues[0].message).toMatch(/Upload it again or remove it/);
        }
    });

    it('checks prices only on packages that are switched on', () => {
        const v = valid();
        v.tiers.premium = { ...v.tiers.premium, price: 'abc' };
        expect(serviceSchema.safeParse(v).success).toBe(false);
        v.tiers.premium.enabled = false;
        expect(serviceSchema.safeParse(v).success).toBe(true);
    });

    it.each([
        ['0', 'more than $0'],
        ['1.005', '2 decimal places'],
        ['2000000', '$1,000,000 or less'],
        ['', 'Enter a price.'],
    ])('rejects the price %s', (price, message) => {
        const v = valid();
        v.tiers.basic.price = price;
        const res = serviceSchema.safeParse(v);
        expect(res.success).toBe(false);
        expect(res.error.issues.find((i) => i.path.join('.') === 'tiers.basic.price').message).toContain(message);
    });

    it('needs at least one package', () => {
        const v = valid();
        for (const k of ['basic', 'standard', 'premium']) v.tiers[k].enabled = false;
        const res = serviceSchema.safeParse(v);
        expect(res.error.issues.map((i) => i.message)).toContain('Offer at least one package.');
    });
});

describe('toServicePayload', () => {
    it('sends numbers, drops switched-off packages and keeps curated fields for staff only', () => {
        const v = valid();
        v.tiers.standard.enabled = false;
        v.tiers.basic.price = '1,299.50';
        v.tiers.basic.revisions = '';
        v.badges = ['Pro'];
        v.is_featured = true;
        const seller = toServicePayload(v);
        expect(Object.keys(seller.tiers)).toEqual(['basic', 'premium']);
        expect(seller.tiers.basic).toMatchObject({ price: 1299.5, revisions: 0 });
        expect(seller).not.toHaveProperty('badges');
        expect(seller).not.toHaveProperty('is_featured');
        const admin = toServicePayload(v, { canCurate: true });
        expect(admin).toMatchObject({ badges: ['Pro'], is_featured: true });
    });
});

describe('serviceErrorPaths', () => {
    it('maps nested tier errors and plain field errors', () => {
        expect(
            serviceErrorPaths({
                title: ['Too long'],
                tiers: { premium: { price: ['The price must be more than $0.'] } },
                faqs: ['Add at most 20 questions.'],
                rating: ['ignored'],
            }),
        ).toEqual([
            ['title', 'Too long'],
            ['tiers.premium.price', 'The price must be more than $0.'],
            ['faqs', 'Add at most 20 questions.'],
        ]);
        expect(serviceErrorPaths({ tiers: ['Offer at least one package.'] })).toEqual([
            ['tiers.basic.enabled', 'Offer at least one package.'],
        ]);
    });
});
