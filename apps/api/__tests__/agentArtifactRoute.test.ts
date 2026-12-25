import { crc32 } from "node:zlib";
import {
    ARTIFACT_IMAGE_MAX_BYTES,
    ARTIFACT_IMAGES_PER_STAGE,
    parseBoardConfig,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { hashRunSecretForTest, RUN_SECRET } from "./agentRunFixtures";

const {
    findWithTokenMock,
    findBoardMock,
    findCardMock,
    findDiscoveryMock,
    storageOnMock,
    putObjectMock,
    deleteObjectMock,
    newEventIdMock,
    appendImageMock,
} = vi.hoisted(() => ({
    findWithTokenMock: vi.fn(),
    findBoardMock: vi.fn(),
    findCardMock: vi.fn(),
    findDiscoveryMock: vi.fn(),
    storageOnMock: vi.fn(),
    putObjectMock: vi.fn(),
    deleteObjectMock: vi.fn(),
    newEventIdMock: vi.fn(),
    appendImageMock: vi.fn(),
}));

// Not `importActual`: the real module reaches Firebase Admin, which needs credentials.
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {},
}));
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => storageOnMock(),
    putObject: (...args: unknown[]) => putObjectMock(...args),
    deleteObjectQuietly: (...args: unknown[]) => deleteObjectMock(...args),
    signReadUrl: vi.fn(),
}));

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        findWithToken: (...args: unknown[]) => findWithTokenMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findById: (...args: unknown[]) => findBoardMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        findById: (...args: unknown[]) => findCardMock(...args),
    },
}));

vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({
    openAuditPullRequest: vi.fn(),
}));
vi.mock("@/(shared)/repositories/backlog-audit.repository", () => ({
    backlogAuditRepository: { findById: vi.fn() },
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        findById: (...args: unknown[]) => findDiscoveryMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        newEventId: () => newEventIdMock(),
        appendImageArtifact: (...args: unknown[]) => appendImageMock(...args),
    },
}));

const { POST } = await import("@/app/(routes)/agent/artifacts/route");

const BOARD_ID = "agent-board-demo--sample-app";
const SLUG = "search-cards";
const CARD_ID = `${BOARD_ID}__${SLUG}`;
const RUN_ID = "run1";
const EVENT_ID = "event-new";
const TOKEN = `kbr_${RUN_ID}_${RUN_SECRET}`;
const parsedConfig = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsedConfig.success) {
    throw new Error("sample config is invalid");
}
const board = {
    id: BOARD_ID,
    config: parsedConfig.data,
    stageSettings: {},
};

const U32_BYTES = 4;
const WHITESPACE = /\s+/g;
const u32 = (value: number) => {
    const bytes = Buffer.alloc(U32_BYTES);
    bytes.writeUInt32BE(value);
    return bytes;
};
const hex = (value: string) =>
    Buffer.from(value.replace(WHITESPACE, ""), "hex");
const chunk = (type: string, data: Buffer = Buffer.alloc(0)) => {
    const typeAndData = Buffer.concat([Buffer.from(type, "latin1"), data]);
    return Buffer.concat([
        u32(data.length),
        typeAndData,
        u32(crc32(typeAndData)),
    ]);
};
const PNG = Buffer.concat([
    hex("89504e470d0a1a0a"),
    chunk("IHDR", hex("00000001 00000001 08 03 00 00 00")),
    chunk("PLTE", hex("ff0000")),
    chunk("IDAT", hex("789c63600000000200 01")),
    chunk("IEND"),
]);

const runRecord = (overrides: Record<string, unknown> = {}) => ({
    id: RUN_ID,
    kind: "card",
    discoveryId: null,
    auditId: null,
    boardId: BOARD_ID,
    cardId: CARD_ID,
    slug: SLUG,
    stageKey: "analyze",
    active: true,
    cycleId: null,
    ...overrides,
});

const cardRecord = (overrides: Record<string, unknown> = {}) => ({
    id: CARD_ID,
    boardId: BOARD_ID,
    slug: SLUG,
    lane: "stage",
    stageKey: "analyze",
    activeRunId: RUN_ID,
    artifactUploads: null,
    ...overrides,
});

type UploadFields = {
    file?: { bytes: Buffer; name: string; type: string };
    stage?: string;
    label?: string;
};

function upload(
    fields: UploadFields = {
        file: { bytes: PNG, name: "board.png", type: "image/png" },
        stage: "analyze",
        label: "Board, tema claro",
    }
): Promise<Response> {
    const form = new FormData();
    if (fields.file) {
        form.append(
            "file",
            new File([new Uint8Array(fields.file.bytes)], fields.file.name, {
                type: fields.file.type,
            })
        );
    }
    if (fields.stage !== undefined) {
        form.append("stage", fields.stage);
    }
    if (fields.label !== undefined) {
        form.append("label", fields.label);
    }
    const request = new Request("http://localhost:3002/agent/artifacts", {
        method: "POST",
        headers: { authorization: `Bearer ${TOKEN}` },
        body: form,
    }) as unknown as NextRequest;
    return POST(request, { params: Promise.resolve({}) });
}

async function errorOf(response: Response) {
    const body = (await response.json()) as { error: { code: string } };
    return { status: response.status, code: body.error.code };
}

beforeEach(() => {
    for (const mock of [
        findWithTokenMock,
        findBoardMock,
        findCardMock,
        findDiscoveryMock,
        storageOnMock,
        putObjectMock,
        deleteObjectMock,
        newEventIdMock,
        appendImageMock,
    ]) {
        mock.mockReset();
    }
    findWithTokenMock.mockResolvedValue({
        run: runRecord(),
        token: {
            tokenHash: hashRunSecretForTest(RUN_SECRET),
            tokenExpiresAt: "2099-01-01T00:00:00.000Z",
        },
    });
    findBoardMock.mockResolvedValue(board);
    findCardMock.mockResolvedValue(cardRecord());
    storageOnMock.mockReturnValue(true);
    putObjectMock.mockResolvedValue(undefined);
    newEventIdMock.mockReturnValue(EVENT_ID);
    appendImageMock.mockImplementation(() =>
        Promise.resolve({ ok: true, event: { id: EVENT_ID } })
    );
});

describe("POST /agent/artifacts", () => {
    it("stores the picture under the card and registers it with its label", async () => {
        const response = await upload();

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(await response.json()).toEqual({ data: { eventId: EVENT_ID } });
        const [path, body, contentType] = putObjectMock.mock.calls[0] ?? [];
        expect(path).toBe(
            `boards/${BOARD_ID}/cards/${CARD_ID}/artifacts/${EVENT_ID}.png`
        );
        expect(Buffer.isBuffer(body)).toBe(true);
        expect(contentType).toBe("image/png");
        expect(appendImageMock).toHaveBeenCalledWith(CARD_ID, {
            eventId: EVENT_ID,
            write: expect.objectContaining({
                boardId: BOARD_ID,
                cardId: CARD_ID,
                stageKey: "analyze",
                type: "artifact",
                runId: RUN_ID,
            }),
            image: { contentType: "image/png", label: "Board, tema claro" },
            limit: ARTIFACT_IMAGES_PER_STAGE,
        });
    });

    it("refuses a stage other than the run's, before storing anything", async () => {
        const response = await upload({
            file: { bytes: PNG, name: "board.png", type: "image/png" },
            stage: "develop",
        });

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.FORBIDDEN,
            code: "AGENT_STAGE_MISMATCH",
        });
        expect(putObjectMock).not.toHaveBeenCalled();
    });

    it("refuses a file that is not PNG, JPEG or WebP", async () => {
        const response = await upload({
            file: {
                bytes: Buffer.from("not a picture"),
                name: "notes.txt",
                type: "text/plain",
            },
            stage: "analyze",
        });

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
            code: "AGENT_ARTIFACT_TYPE_NOT_ALLOWED",
        });
    });

    it("refuses a picture over the size limit", async () => {
        const oversized = Buffer.concat([
            PNG,
            Buffer.alloc(ARTIFACT_IMAGE_MAX_BYTES),
        ]);
        const response = await upload({
            file: { bytes: oversized, name: "big.png", type: "image/png" },
            stage: "analyze",
        });

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.PAYLOAD_TOO_LARGE,
            code: "AGENT_ARTIFACT_TOO_LARGE",
        });
        expect(putObjectMock).not.toHaveBeenCalled();
    });

    it("asks for the stage field", async () => {
        const response = await upload({
            file: { bytes: PNG, name: "board.png", type: "image/png" },
        });

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.BAD_REQUEST,
            code: "VALIDATION_FAILED",
        });
    });

    it("refuses once the run already uploaded the limit, without storing", async () => {
        findCardMock.mockResolvedValue(
            cardRecord({
                artifactUploads: {
                    runId: RUN_ID,
                    count: ARTIFACT_IMAGES_PER_STAGE,
                },
            })
        );

        const response = await upload();

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "AGENT_ARTIFACT_LIMIT_REACHED",
        });
        expect(putObjectMock).not.toHaveBeenCalled();
    });

    it("counts only the pictures of the current run", async () => {
        findCardMock.mockResolvedValue(
            cardRecord({
                artifactUploads: {
                    runId: "older-run",
                    count: ARTIFACT_IMAGES_PER_STAGE,
                },
            })
        );

        const response = await upload();

        expect(response.status).toBe(HTTP_STATUS.CREATED);
    });

    it("removes the stored object when the write is refused", async () => {
        appendImageMock.mockResolvedValue({
            ok: false,
            code: "AGENT_ARTIFACT_LIMIT_REACHED",
        });

        const response = await upload();

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "AGENT_ARTIFACT_LIMIT_REACHED",
        });
        expect(deleteObjectMock).toHaveBeenCalledWith(
            `boards/${BOARD_ID}/cards/${CARD_ID}/artifacts/${EVENT_ID}.png`
        );
    });

    it("refuses after the run closed", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ active: false }),
            token: {
                tokenHash: hashRunSecretForTest(RUN_SECRET),
                tokenExpiresAt: "2099-01-01T00:00:00.000Z",
            },
        });

        expect(await errorOf(await upload())).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "AGENT_RUN_CLOSED",
        });
    });

    it("answers 503 without storage", async () => {
        storageOnMock.mockReturnValue(false);

        expect(await errorOf(await upload())).toEqual({
            status: HTTP_STATUS.SERVICE_UNAVAILABLE,
            code: "STORAGE_NOT_CONFIGURED",
        });
    });

    it("is not available to a discovery run", async () => {
        findWithTokenMock.mockResolvedValue({
            run: runRecord({ kind: "discovery", discoveryId: "d1" }),
            token: {
                tokenHash: hashRunSecretForTest(RUN_SECRET),
                tokenExpiresAt: "2099-01-01T00:00:00.000Z",
            },
        });
        findDiscoveryMock.mockResolvedValue({ id: "d1", boardId: BOARD_ID });

        expect(await errorOf(await upload())).toEqual({
            status: HTTP_STATUS.NOT_IMPLEMENTED,
            code: "AGENT_TOOL_NOT_AVAILABLE",
        });
    });

    it("refuses a request without the run token", async () => {
        const request = new Request("http://localhost:3002/agent/artifacts", {
            method: "POST",
            body: new FormData(),
        }) as unknown as NextRequest;

        const response = await POST(request, { params: Promise.resolve({}) });

        expect(await errorOf(response)).toEqual({
            status: HTTP_STATUS.UNAUTHORIZED,
            code: "AGENT_TOKEN_INVALID",
        });
    });
});
