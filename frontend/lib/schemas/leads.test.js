import { describe, expect, it } from 'vitest';
import { sellerContactSchema, sellerContactToBody } from './leads';

const valid = {
    name: 'Ada Client',
    email: 'ada@example.com',
    subject: 'Scraper for 3 shops',
    message: 'I need prices from three shops every morning.',
    budget: '',
};

describe('sellerContactSchema', () => {
    it('accepts a complete brief and makes the budget optional', () => {
        expect(sellerContactSchema.safeParse(valid).success).toBe(true);
        const { budget: _budget, ...noBudget } = valid;
        expect(sellerContactSchema.safeParse(noBudget).success).toBe(true);
    });

    it('rejects a bad email, short message and long budget', () => {
        const errors = (v) => sellerContactSchema.safeParse(v).error?.issues.map((i) => i.path[0]);
        expect(errors({ ...valid, email: 'nope' })).toEqual(['email']);
        expect(errors({ ...valid, message: 'hi' })).toEqual(['message']);
        expect(errors({ ...valid, budget: 'x'.repeat(101) })).toEqual(['budget']);
    });

    it('maps to the API body and leaves an empty budget out', () => {
        expect(sellerContactToBody({ ...valid, name: ' Ada ', budget: ' ' })).toEqual({
            client_name: 'Ada',
            client_email: 'ada@example.com',
            title: 'Scraper for 3 shops',
            description: 'I need prices from three shops every morning.',
        });
        expect(sellerContactToBody({ ...valid, budget: '$300' }).estimated_budget).toBe('$300');
    });
});
