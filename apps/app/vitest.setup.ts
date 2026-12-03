// jsdom has no ResizeObserver; components that measure themselves only need it not to throw.
globalThis.ResizeObserver ??= class {
    observe() {
        // Nothing to observe in jsdom.
    }
    unobserve() {
        // Nothing to observe in jsdom.
    }
    disconnect() {
        // Nothing to observe in jsdom.
    }
};
