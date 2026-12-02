/**
 * Close a WebSocket without the browser's "closed before the connection is established"
 * warning: a socket still connecting is closed as soon as it opens instead. Handlers are
 * detached first so a late frame or close can't touch state that's gone.
 */
export function closeSocket(ws) {
    if (!ws) return;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
    if (ws.readyState === 0 /* CONNECTING */) {
        ws.onopen = () => ws.close();
    } else {
        ws.onopen = null;
        ws.close();
    }
}
