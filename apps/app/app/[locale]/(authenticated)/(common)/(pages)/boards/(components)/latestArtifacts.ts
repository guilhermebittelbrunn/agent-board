import type {
    CardEventViewDTO,
    CardFileArtifactDTO,
    CardImageArtifactDTO,
} from "@repo/sdk/src/types";

export type CardArtifactEvent = Extract<CardEventViewDTO, { type: "artifact" }>;

export type CardFileArtifactEvent = CardArtifactEvent & {
    artifact: CardFileArtifactDTO;
};

export type CardImageArtifactEvent = CardArtifactEvent & {
    artifact: CardImageArtifactDTO;
};

const newestFirst = (left: CardArtifactEvent, right: CardArtifactEvent) =>
    right.createdAt.localeCompare(left.createdAt) ||
    right.id.localeCompare(left.id);

const isFileArtifact = (
    event: CardEventViewDTO
): event is CardFileArtifactEvent =>
    event.type === "artifact" && event.artifact.kind === "file";

const isImageArtifact = (
    event: CardEventViewDTO
): event is CardImageArtifactEvent =>
    event.type === "artifact" && event.artifact.kind === "image";

/** One entry per committed file, the most recent attachment winning, newest first. */
export function latestArtifacts(
    events: CardEventViewDTO[]
): CardFileArtifactEvent[] {
    const byPath = new Map<string, CardFileArtifactEvent>();
    for (const event of events) {
        if (!isFileArtifact(event)) {
            continue;
        }
        const known = byPath.get(event.artifact.path);
        if (
            known === undefined ||
            known.createdAt.localeCompare(event.createdAt) <= 0
        ) {
            byPath.set(event.artifact.path, event);
        }
    }
    return [...byPath.values()].sort(newestFirst);
}

/** Every picture the stages uploaded, newest first. */
export function artifactImages(
    events: CardEventViewDTO[]
): CardImageArtifactEvent[] {
    return events.filter(isImageArtifact).sort(newestFirst);
}

/** The most recent file attachment of the path that came after `createdAt`, or `null` when none did. */
export function newerArtifactOf(
    events: CardEventViewDTO[],
    current: { path: string; createdAt: string }
): CardFileArtifactEvent | null {
    return (
        events
            .filter(isFileArtifact)
            .filter(
                (event) =>
                    event.artifact.path === current.path &&
                    event.createdAt.localeCompare(current.createdAt) > 0
            )
            .sort(newestFirst)[0] ?? null
    );
}
