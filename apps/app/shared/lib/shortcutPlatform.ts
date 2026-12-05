const APPLE_PLATFORM = /Mac|iPhone|iPad|iPod/;

export const isApplePlatform = (userAgent: string): boolean =>
    APPLE_PLATFORM.test(userAgent);
