import { createContext } from "react";

/** `path` is `null` for the file the event itself recorded, or the path a relative link led to. */
export type ArtifactPreviewTarget = { eventId: string; path: string | null };

export type ArtifactPreviewContextValue = {
    open: (target: ArtifactPreviewTarget) => void;
};

/** `null` outside the card detail, where artifacts keep linking to GitHub. */
export const ArtifactPreviewContext =
    createContext<ArtifactPreviewContextValue | null>(null);
