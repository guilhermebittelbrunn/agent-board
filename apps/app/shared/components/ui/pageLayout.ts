export const PAGE_GUTTER_CLASS = "px-4 sm:px-6";

export const PAGE_TOPBAR_CLASS = `flex h-12 shrink-0 items-center gap-2 ${PAGE_GUTTER_CLASS}`;

export const PAGE_BODY_CLASS = `flex max-w-full flex-1 flex-col gap-0 pb-8 ${PAGE_GUTTER_CLASS}`;

/** A page that ends at the bottom of the window and scrolls inside its own areas. */
export const PAGE_FILL_CLASS = "min-h-0 pb-4";

export const PAGE_FILL_HEADER_CLASS = "shrink-0 max-md:pb-3";

export const PAGE_NARROW_CLASS = "flex w-full max-w-4xl flex-1 flex-col";

export const PAGE_HEADER_SPACING_CLASS = "pt-1 pb-6";

export const STICKY_ACTION_BAR_CLASS =
    "sticky bottom-0 z-10 mt-6 flex w-full flex-wrap items-center justify-end gap-2 border-t bg-background/85 py-3 backdrop-blur-md supports-backdrop-filter:bg-background/70";

export type PageWidth = "full" | "narrow";
