import { describe, expect, it } from 'vitest';
import { contentCover, contentGallery, contentImages } from './content-images';

const toUrl = (u) => (u.startsWith('/media/') ? `http://api.test${u}` : u);

describe('content images', () => {
    it('prefers cover_url, then the uploaded file, then the editor URL', () => {
        expect(contentCover({ cover_url: 'https://a/1.png', featured_image: '/media/x.png' })).toBe('https://a/1.png');
        expect(contentCover({ featured_image: '/media/x.png', cover_image_url: 'https://a/2.png' }, toUrl)).toBe(
            'http://api.test/media/x.png',
        );
        expect(contentCover({ cover_image_url: 'https://a/2.png' })).toBe('https://a/2.png');
        expect(contentCover({})).toBe('');
    });

    it('lists the cover first, then the gallery without blanks, duplicates or the cover again', () => {
        const item = { cover_url: 'https://a/c.png', gallery: ['https://a/1.png', '', 'https://a/c.png', 'https://a/1.png', '/media/2.png'] };
        expect(contentGallery(item, toUrl, 'https://a/c.png')).toEqual(['https://a/1.png', 'http://api.test/media/2.png']);
        expect(contentImages(item, toUrl)).toEqual(['https://a/c.png', 'https://a/1.png', 'http://api.test/media/2.png']);
        expect(contentImages({ gallery: ['https://a/1.png'] })).toEqual(['https://a/1.png']);
    });
});
