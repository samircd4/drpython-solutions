/** "just now", "5m ago", "3h ago", "2d ago", then a local date. */
export function timeAgo(dateStr, now = Date.now()) {
    if (!dateStr) return '—';
    const diff = Math.floor((now - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return new Date(dateStr).toLocaleDateString();
}
