export const centsToMoney = (cents) => {
    const value = Number(cents || 0) / 100;
    return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const valueToMoney = (value) => {
    const numeric = Number(value || 0);
    if (!Number.isFinite(numeric)) return '0.00';
    return numeric.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const invoicePaymentLabel = (status) => (status === 'paid' ? 'Paid' : 'Unpaid');

/** File size from a byte count (the API sends it as a string). Empty or unknown sizes show a dash. */
export function formatBytes(value) {
    const bytes = Number(value);
    if (!value || !Number.isFinite(bytes) || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
