/**
 * Image helpers for CMS content (case studies, blog posts). The API sends `cover_url` (uploaded
 * file first, then the editor's URL) and `gallery` (ordered absolute URLs).
 */

/** The cover URL for a post or case study, through `toUrl` (e.g. getFullMediaUrl). */
export function contentCover(item, toUrl = (u) => u) {
    const raw = item?.cover_url || item?.featured_image || item?.image || item?.cover_image_url || '';
    return raw ? toUrl(raw) || '' : '';
}

/** Gallery URLs, without blanks or anything equal to `exclude` (usually the cover). */
export function contentGallery(item, toUrl = (u) => u, exclude = '') {
    const list = Array.isArray(item?.gallery) ? item.gallery : [];
    return [...new Set(list.filter(Boolean).map(toUrl).filter(Boolean))].filter((u) => u !== exclude);
}

/** Cover first, then the gallery: what a carousel shows. */
export function contentImages(item, toUrl = (u) => u) {
    const cover = contentCover(item, toUrl);
    return [...(cover ? [cover] : []), ...contentGallery(item, toUrl, cover)];
}
