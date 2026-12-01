import '@testing-library/jest-dom/vitest';

// jsdom has no ResizeObserver; Radix primitives (radio group, select, popover) measure with it.
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
}
