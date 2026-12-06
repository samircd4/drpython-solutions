/**
 * Puts a DRF 400 body (`{field: ["msg"]}`) onto react-hook-form fields.
 * Returns the message for anything that isn't one of `fields` (detail, non_field_errors…),
 * or '' when every error landed on a field. `fallback` is used when nothing usable came back.
 */
export function applyServerErrors(form, err, fields, fallback = 'Something went wrong. Please try again.') {
    const data = err?.data && typeof err.data === 'object' ? err.data : null;
    if (!data) return err?.message || fallback;

    const toText = (v) => (Array.isArray(v) ? v.join(' ') : String(v));
    let focused = false;
    const leftover = [];
    for (const [key, value] of Object.entries(data)) {
        if (fields.includes(key)) {
            form.setError(key, { message: toText(value) }, { shouldFocus: !focused });
            focused = true;
        } else {
            leftover.push(toText(value));
        }
    }
    if (focused) return leftover.join(' ');
    return leftover.join(' ') || err?.message || fallback;
}
