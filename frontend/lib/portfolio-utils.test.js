import { describe, expect, it } from 'vitest';
import {
    categoriesOf,
    categoryLabel,
    monthYear,
    projectCover,
    projectHref,
    projectTags,
    similarProjectHref,
} from './portfolio-utils';

describe('portfolio utils', () => {
    it('labels known and unknown categories', () => {
        expect(categoryLabel('web_scraping')).toBe('Web scraping');
        expect(categoryLabel('api_automation')).toBe('APIs & automation');
        expect(categoryLabel('data-pipelines')).toBe('Data pipelines');
        expect(categoryLabel(null)).toBe('');
    });

    it('reads tags as objects or strings, falling back to technologies', () => {
        expect(projectTags({ tags: [{ name: 'Python' }, 'Docker', { name: '' }] })).toEqual(['Python', 'Docker']);
        expect(projectTags({ tags: [], technologies: ['Django'] })).toEqual(['Django']);
        expect(projectTags({})).toEqual([]);
    });

    it('builds links from slug or id', () => {
        expect(projectHref({ id: 'PF-1', slug: 'crm sync' })).toBe('/portfolio/crm%20sync');
        expect(projectHref({ id: 'PF-1' })).toBe('/portfolio/PF-1');
    });

    it('prefers the uploaded image over the cover URL', () => {
        expect(projectCover({ image: '/media/a.png', cover_image_url: 'https://x/b.png' }, (u) => `API${u}`)).toBe('API/media/a.png');
        expect(projectCover({ cover_image_url: 'https://x/b.png' })).toBe('https://x/b.png');
        expect(projectCover({})).toBe('');
    });

    it('orders categories known-first and drops empties', () => {
        const projects = [{ category: 'zeta' }, { category: 'api_automation' }, { category: 'web_scraping' }, {}];
        expect(categoriesOf(projects)).toEqual(['web_scraping', 'api_automation', 'zeta']);
    });

    it('formats month and year in UTC', () => {
        expect(monthYear('2026-07-31T23:30:00Z')).toBe('July 2026');
        expect(monthYear('not a date')).toBe('');
        expect(monthYear(null)).toBe('');
    });

    it('prefills /start-project with the project title', () => {
        const href = similarProjectHref({ title: 'CRM sync' });
        expect(href.startsWith('/start-project?brief=')).toBe(true);
        expect(decodeURIComponent(href.split('=')[1])).toContain('"CRM sync"');
    });
});
