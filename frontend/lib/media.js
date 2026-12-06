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
