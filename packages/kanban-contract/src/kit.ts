export const KIT_VERSION = 10;
export const KIT_VERSION_PATH = ".kanban/kit-version";

const KIT_VERSION_TEXT = /^\s*(\d{1,6})\s*$/;

/** Reads the content of `.kanban/kit-version`; anything but a positive integer is `null`. */
export function parseKitVersion(text: string): number | null {
    const match = KIT_VERSION_TEXT.exec(text);
    if (!match) {
        return null;
    }
    const version = Number(match[1]);
    return version >= 1 ? version : null;
}

export function isKitOutdated(version: number | null): boolean {
    return version === null || version < KIT_VERSION;
}
