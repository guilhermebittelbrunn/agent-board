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

// jsdom has no matchMedia; viewport hooks read it on every render.
const noop = () => {
    // jsdom never changes the viewport, so no listener ever fires.
};
if (typeof window !== "undefined") {
    window.matchMedia ??= ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: noop,
        removeListener: noop,
        addEventListener: noop,
        removeEventListener: noop,
        dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
}
