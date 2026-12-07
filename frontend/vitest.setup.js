import '@testing-library/jest-dom/vitest';

// jsdom has no ResizeObserver; Radix primitives (radio group, select, popover) measure with it.
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
}

// jsdom has no matchMedia; useMediaQuery / useIsMobile read it. Default to "no match"
// (narrow screen); a test can replace it to render the wide layout.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = (query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent: () => false,
    });
}

// jsdom has no pointer capture or scrollIntoView; Radix Select calls both when it opens.
if (typeof Element !== 'undefined') {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
}
