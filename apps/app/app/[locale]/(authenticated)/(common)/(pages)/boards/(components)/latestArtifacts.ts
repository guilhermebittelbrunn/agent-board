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

export type ArtifactStageGroup = {
    /** `null` only for an event written outside a stage. */
    stageKey: string | null;
    files: CardFileArtifactEvent[];
    images: CardImageArtifactEvent[];
};

export type ArtifactsByStage = {
    current: ArtifactStageGroup[];
    /** What was attached before the card's last reopening; `null` when nothing was. */
    beforeReopen: { reopenedAt: string; groups: ArtifactStageGroup[] } | null;
};

const oldestFirst = (left: CardArtifactEvent, right: CardArtifactEvent) =>
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id);

export function lastReopenedAt(events: CardEventViewDTO[]): string | null {
    let latest: string | null = null;
    for (const event of events) {
        if (
            event.type === "reopened" &&
            (latest === null || event.createdAt.localeCompare(latest) > 0)
        ) {
            latest = event.createdAt;
        }
    }
    return latest;
}

function groupByStage(
    files: CardFileArtifactEvent[],
    images: CardImageArtifactEvent[],
    stageOrder: readonly string[]
): ArtifactStageGroup[] {
    const keys = new Set<string | null>(stageOrder);
    for (const event of [...files, ...images].sort(oldestFirst)) {
        keys.add(event.stageKey);
    }
    const known = [...keys].filter((key) => key !== null);
    const ordered = keys.has(null) ? [...known, null] : known;

    return ordered
        .map((stageKey) => ({
            stageKey,
            files: files
                .filter((event) => event.stageKey === stageKey)
                .sort(oldestFirst),
            images: images
                .filter((event) => event.stageKey === stageKey)
                .sort(oldestFirst),
        }))
        .filter((group) => group.files.length + group.images.length > 0);
}

/**
 * Files (one per path, the latest attachment winning) and pictures, by the stage that
 * attached them: stages in `stageOrder` first, in that order, then stages the board no
 * longer has in the order they first appear, then events without a stage.
 */
export function groupArtifactsByStage(
    events: CardEventViewDTO[],
    stageOrder: readonly string[]
): ArtifactsByStage {
    const files = latestArtifacts(events);
    const images = artifactImages(events);
    const reopenedAt = lastReopenedAt(events);
    const isBefore = (event: CardArtifactEvent) =>
        reopenedAt !== null && event.createdAt.localeCompare(reopenedAt) < 0;

    const current = groupByStage(
        files.filter((event) => !isBefore(event)),
        images.filter((event) => !isBefore(event)),
        stageOrder
    );
    const before = groupByStage(
        files.filter(isBefore),
        images.filter(isBefore),
        stageOrder
    );

    return {
        current,
        beforeReopen:
            reopenedAt !== null && before.length > 0
                ? { reopenedAt, groups: before }
                : null,
    };
}
