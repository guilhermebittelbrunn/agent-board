import type { CardEventViewDTO } from "@repo/sdk/src/types";

const START = Date.parse("2026-11-26T10:00:00.000Z");
const MS_PER_MINUTE = 60_000;

const BASE = {
    boardId: "agent-board-demo--sample-app",
    cardId: "agent-board-demo--sample-app__search-cards",
    runId: null,
    isOwn: false,
    author: { kind: "agent" as const, name: "planejador-tarefa" },
};

/** An event at minute `minute` of the card, in the stage given (`null` for Tasks or Done). */
export function updateAt(
    id: string,
    minute: number,
    stageKey: string | null,
    lane: CardEventViewDTO["lane"] = stageKey === null ? "tasks" : "stage"
): CardEventViewDTO {
    const at = new Date(START + minute * MS_PER_MINUTE).toISOString();
    return {
        ...BASE,
        id,
        stageKey,
        lane,
        type: "update",
        markdown: id,
        createdAt: at,
        updatedAt: at,
    };
}

export function artifactAt(
    id: string,
    minute: number,
    path: string,
    commitSha: string
): CardEventViewDTO {
    return {
        ...updateAt(id, minute, "analyze"),
        type: "artifact",
        artifact: { kind: "file", path, commitSha, summary: null },
    } as CardEventViewDTO;
}

/** The same event, written by another stage (`null` for outside any stage). */
export const inStage = (
    event: CardEventViewDTO,
    stageKey: string | null
): CardEventViewDTO => ({ ...event, stageKey });

/** The same file artifact, with the summary the stage sent. */
export function withSummary(
    event: CardEventViewDTO,
    summary: string
): CardEventViewDTO {
    if (event.type !== "artifact" || event.artifact.kind !== "file") {
        throw new Error("not a file artifact");
    }
    return { ...event, artifact: { ...event.artifact, summary } };
}

export function reopenedAt(id: string, minute: number): CardEventViewDTO {
    return {
        ...updateAt(id, minute, null),
        type: "reopened",
        target: "stage",
    } as CardEventViewDTO;
}

export function imageAt(
    id: string,
    minute: number,
    label: string | null,
    previewUrl: string | null = `https://storage.example/${id}.png`
): CardEventViewDTO {
    return {
        ...updateAt(id, minute, "test"),
        type: "artifact",
        artifact: {
            kind: "image",
            contentType: "image/png",
            label,
            previewUrl,
            expiredAt: null,
        },
    } as CardEventViewDTO;
}

export function expiredImageAt(
    id: string,
    minute: number,
    label: string | null
): CardEventViewDTO {
    const event = imageAt(id, minute, label, null);
    return {
        ...event,
        artifact: {
            ...(event as { artifact: object }).artifact,
            expiredAt: "2026-12-17T04:00:00.000Z",
        },
    } as CardEventViewDTO;
}
