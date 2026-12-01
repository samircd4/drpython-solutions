import { describe, expect, it } from 'vitest';
import {
    DEFAULT_FILTERS,
    amountDueNow,
    availableTiers,
    deliveryDays,
    filterServices,
    formatPrice,
    mergeServiceReviews,
    normalizeTier,
    parsePrice,
    ratingSummary,
    startingPrice,
} from './service-utils';

describe('prices', () => {
    it('parses numbers, strings and junk', () => {
        expect(parsePrice(199)).toBe(199);
        expect(parsePrice('$1,299.50')).toBe(1299.5);
        expect(parsePrice('abc')).toBe(0);
        expect(parsePrice(null)).toBe(0);
    });

    it('formats whole and fractional dollars', () => {
        expect(formatPrice(1299)).toBe('$1,299');
        expect(formatPrice('99.5')).toBe('$99.50');
    });

    it('uses the lowest tier price, falling back to service.price', () => {
        expect(startingPrice({ tiers: { basic: { price: '$300' }, standard: { price: 150 } } })).toBe(150);
        expect(startingPrice({ price: 42, tiers: {} })).toBe(42);
    });

    it('matches the backend deposit rule (>= $100 pays 50%)', () => {
        expect(amountDueNow(99)).toEqual({ isDeposit: false, due: 99 });
        expect(amountDueNow(100)).toEqual({ isDeposit: true, due: 50 });
        expect(amountDueNow(199.99)).toEqual({ isDeposit: true, due: 99.99 });
    });
});

describe('tiers', () => {
    it('normalises editor and legacy field names', () => {
        expect(normalizeTier({ name: 'Starter', description: 'd', delivery_time: '3 days', price: '$50', revisions: 2 }, {}, 'basic')).toEqual({
            key: 'basic',
            title: 'Starter',
            desc: 'd',
            delivery: '3 days',
            price: 50,
            revisions: 2,
            features: [],
        });
        expect(normalizeTier({ title: 'Pro', desc: 'x', delivery: '1 week' }, { price: 10 }, 'premium').title).toBe('Pro');
    });

    it('returns only defined tiers in order', () => {
        const tiers = availableTiers({ tiers: { premium: { price: 3 }, basic: { price: 1 } } });
        expect(tiers.map((t) => t.key)).toEqual(['basic', 'premium']);
        expect(availableTiers({})).toEqual([]);
    });
});

describe('reviews', () => {
    it('merges public and curated reviews without duplicates', () => {
        const pub = [
            { id: 'svc_1', client_name: 'Ana', rating: 5, text: 'Great', rating_communication: 5 },
            { id: 'proj_9', client_name: 'Bo Li', rating: 4, comment: 'Good', rating_communication: 4, rating_quality: 5, rating_timeliness: 3 },
        ];
        const curated = [
            { id: 1, name: 'Ana', rating: 5, text: 'Great', budget: '$500', date_text: 'May 2026' },
            { id: 2, name: 'Cy', rating: 3, text: 'Ok' },
        ];
        const merged = mergeServiceReviews(pub, curated);
        expect(merged.map((r) => r.id)).toEqual(['svc_1', 'proj_9', 'svc_2']);
        expect(merged[0]).toMatchObject({ budget: '$500', date: 'May 2026', subRatings: null });
        expect(merged[1]).toMatchObject({ initials: 'BL', subRatings: { communication: 4, quality: 5, timeliness: 3 } });
    });

    it('summarises only real ratings', () => {
        expect(ratingSummary([])).toEqual({
            average: null,
            count: 0,
            distribution: [5, 4, 3, 2, 1].map((star) => ({ star, count: 0, percent: 0 })),
        });
        const s = ratingSummary([{ rating: 5 }, { rating: 4 }, { rating: null }]);
        expect(s.average).toBe(4.5);
        expect(s.count).toBe(2);
        expect(s.distribution[0]).toEqual({ star: 5, count: 1, percent: 50 });
    });
});

describe('listing filters', () => {
    const services = [
        { id: 'SVC-1', title: 'Scraper', category: 'Data', delivery: '24 hours', tiers: { basic: { price: 50 } }, rating: 4, created_at: '2026-01-01' },
        { id: 'SVC-2', title: 'Store', category: 'Web', delivery: '5 days', tiers: { basic: { price: 600 } }, rating: 5, created_at: '2026-03-01' },
        { id: 'SVC-3', title: 'API', category: 'Web', delivery: '2 weeks', price: 250, seller: { name: 'Scrape Co' }, created_at: '2026-02-01' },
    ];

    it('reads delivery text as days', () => {
        expect(deliveryDays('24 hours')).toBe(1);
        expect(deliveryDays('2 weeks')).toBe(14);
        expect(deliveryDays('')).toBe(Infinity);
    });

    it('searches title, seller and category', () => {
        expect(filterServices(services, { search: 'scrap' }).map((s) => s.id)).toEqual(['SVC-1', 'SVC-3']);
    });

    it('filters by saved ids, category, delivery and budget', () => {
        expect(filterServices(services, { savedIds: ['SVC-2'] }).map((s) => s.id)).toEqual(['SVC-2']);
        expect(filterServices(services, { filters: { ...DEFAULT_FILTERS, category: 'Web' } })).toHaveLength(2);
        expect(filterServices(services, { filters: { ...DEFAULT_FILTERS, delivery: 'Up to 7 days' } }).map((s) => s.id)).toEqual(['SVC-1', 'SVC-2']);
        expect(filterServices(services, { filters: { ...DEFAULT_FILTERS, budget: '$100 – $300' } }).map((s) => s.id)).toEqual(['SVC-3']);
    });

    it('sorts by price, date and rating', () => {
        const ids = (sort) => filterServices(services, { filters: { ...DEFAULT_FILTERS, sort } }).map((s) => s.id);
        expect(ids('Price: low to high')).toEqual(['SVC-1', 'SVC-3', 'SVC-2']);
        expect(ids('Price: high to low')).toEqual(['SVC-2', 'SVC-3', 'SVC-1']);
        expect(ids('Newest')).toEqual(['SVC-2', 'SVC-3', 'SVC-1']);
        expect(ids('Top rated')).toEqual(['SVC-2', 'SVC-1', 'SVC-3']);
    });
});
