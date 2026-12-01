// Mirrors backend/apps/chat/services.py. The server is the real check; this
// only gives the visitor an instant, friendly error.

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
export const ALLOWED_EXTENSIONS = [...IMAGE_EXTENSIONS, 'pdf', 'txt', 'csv', 'docx', 'xlsx', 'zip'];

/** Value for <input type="file" accept>. */
export const ATTACHMENT_ACCEPT = ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',');

export function fileExtension(name) {
    const clean = String(name || '').split(/[?#]/)[0];
    const dot = clean.lastIndexOf('.');
    return dot === -1 ? '' : clean.slice(dot + 1).toLowerCase();
}

export function isImageName(name) {
    return IMAGE_EXTENSIONS.includes(fileExtension(name));
}

/** Returns an error message, or null when the file is fine to send. */
export function validateAttachment(file) {
    if (!file) return null;
    if (!ALLOWED_EXTENSIONS.includes(fileExtension(file.name))) {
        return "This file type isn't allowed. Send an image, PDF, TXT, CSV, DOCX, XLSX or ZIP file.";
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
        return 'File is larger than 10 MB.';
    }
    if (file.size === 0) {
        return 'This file is empty.';
    }
    return null;
}

/** 1536 → "1.5 KB" */
export function formatBytes(bytes) {
    if (bytes == null || Number.isNaN(bytes)) return '';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i += 1;
    }
    return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[i]}`;
}

/** File name from an attachment URL when the API didn't send one. */
export function nameFromUrl(url) {
    if (!url) return '';
    const last = String(url).split(/[?#]/)[0].split('/').pop() || '';
    try {
        return decodeURIComponent(last);
    } catch {
        return last;
    }
}
