import { API_BASE_URL } from '@/lib/api';

// Image upload limits shared by the CMS and service editors. They mirror the API:
// apps/cms/services.py (MAX_IMAGE_BYTES, ALLOWED_IMAGE_FORMATS, MAX_GALLERY_IMAGES) and
// apps/services/services.py (MAX_GALLERY_IMAGES).

export const MAX_GALLERY_IMAGES = 12;

/** What the file pickers offer; the server checks the bytes, not this list. */
export const ACCEPTED_IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/gif';

/** The server's reason for a refused upload ({"file": ["Images must be 5 MB or smaller."]}). */
export function uploadErrorMessage(err) {
    const reason = err?.data?.file;
    return (Array.isArray(reason) ? reason[0] : reason) || err?.message || 'Upload failed';
}

/** Upload rules in words, for hints next to the image fields. */
export const IMAGE_FILE_RULES = 'JPEG, PNG, WebP or GIF, up to 5 MB each.';

/**
 * Service images are shown at 16:10 (catalogue card and service page). 1600 × 1000 px stays sharp on
 * large and high-density screens; under 1200 × 750 px looks soft. Mirrors the cards' aspect-[16/10].
 */
export const SERVICE_IMAGE_SIZE = { width: 1600, height: 1000, minWidth: 1200, minHeight: 750 };

// A path on this site: "/media/…" (uploads) or "/images/…" (the frontend's public folder). Older
// listings store these instead of full URLs. Same rule as apps/services/services.clean_image_ref.
const SITE_IMAGE_PATH = /^\/(?!\/)[A-Za-z0-9._~%+/-]+$/;

/** An image value the API accepts: an http(s) URL or a site path. */
export const isImageRef = (v) =>
    /^https?:\/\/\S+$/i.test(v) || (SITE_IMAGE_PATH.test(v) && !v.includes('..'));

/** Where to load a stored image from: "/media/…" lives on the API host, everything else as is. */
export function imageSrc(value) {
    const v = String(value ?? '').trim();
    return v.startsWith('/media/') ? `${API_BASE_URL}${v}` : v;
}
