import { describe, expect, it } from 'vitest';
import {
    DEFAULT_SELLER_SORT,
    languageLabels,
    localTime,
    memberSince,
    parseSellerFilters,
    sellerFiltersToQuery,
    sellerHref,
    sellerInitials,
    sellerRating,
    timezoneCity,
} from './seller-utils';

describe('seller-utils', () => {
    it('links only sellers with a slug', () => {
        expect(sellerHref('jane-doe')).toBe('/sellers/jane-doe');
        expect(sellerHref(null)).toBeNull();
        expect(sellerHref('')).toBeNull();
    });

    it('makes initials', () => {
        expect(sellerInitials('Jane Mary Doe')).toBe('JM');
        expect(sellerInitials('jane')).toBe('J');
        expect(sellerInitials('  ')).toBe('?');
    });

    it('shows a rating only when there are reviews', () => {
        expect(sellerRating({ rating: 4.86, reviews_count: 3 })).toBe('4.9');
        expect(sellerRating({ rating: 5, reviews_count: 0 })).toBeNull();
        expect(sellerRating({ rating: null, reviews_count: 2 })).toBeNull();
    });

    it('formats member since and local time', () => {
        expect(memberSince('2026-12-02T01:18:28Z')).toBe('Dec 2026');
        expect(memberSince('nope')).toBe('');
        const noon = new Date('2026-06-01T12:00:00Z');
        expect(localTime('Asia/Dhaka', noon)).toBe('6:00 PM');
        expect(localTime('Not/AZone', noon)).toBe('');
        expect(localTime('', noon)).toBe('');
        expect(timezoneCity('America/New_York')).toBe('New York');
    });

    it('round-trips filters through the URL and drops unknown sorts', () => {
        const filters = parseSellerFilters(new URLSearchParams('q=scraper&skill=Django&level=Level%201%20Seller&sort=-joined_at'));
        expect(filters).toEqual({ search: 'scraper', skill: 'Django', level: 'Level 1 Seller', ordering: '-joined_at' });
        expect(parseSellerFilters(new URLSearchParams(sellerFiltersToQuery(filters)))).toEqual(filters);

        expect(parseSellerFilters(new URLSearchParams('sort=price')).ordering).toBe(DEFAULT_SELLER_SORT);
        expect(sellerFiltersToQuery({ search: ' ', skill: '', level: '', ordering: DEFAULT_SELLER_SORT })).toBe('');
    });

    it('labels languages', () => {
        expect(languageLabels([{ name: 'English', level: 'fluent' }, { name: 'Bangla' }, 'French', { name: '' }])).toEqual([
            'English (fluent)',
            'Bangla',
            'French',
        ]);
        expect(languageLabels(null)).toEqual([]);
    });
});
