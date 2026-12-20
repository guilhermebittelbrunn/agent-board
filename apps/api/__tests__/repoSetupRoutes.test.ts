import type { GithubRepoRole } from "@repo/kanban-contract";
import type { UserDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import {
    FIXTURE_BOARD_TEMPLATE,
    FIXTURE_LOCK,
    FIXTURE_MANIFEST,
} from "@/(shared)/lib/repo-setup/fixtures/preset-fixture";
import { repoSetupMapper } from "@/(shared)/mappers/repo-setup.mapper";

const mocks = vi.hoisted(() => ({
    getGithubClient: vi.fn(),
    env: {
        GITHUB_APP_SLUG: "agent-board" as string | undefined,
        BOARD_PRESET_REF: "generic/v1.0.0" as string | undefined,
    },
    findById: vi.fn(),
    openForRepository: vi.fn(),
    save: vi.fn(),
    linksFor: vi.fn(),
    runFindById: vi.fn(),
    advance: vi.fn(),
    after: vi.fn(),
    skipAdaptation: vi.fn(),
    recheck: vi.fn(),
    settle: vi.fn(),
    loadPreset: vi.fn(),
    detect: vi.fn(),
    profile: {
        id: "p1",
        github: { login: "octo" },
    } as unknown as UserDTO,
}));

vi.mock("next/server", () => ({
    after: (task: () => unknown) => mocks.after(task),
}));
vi.mock("@/app/(guards)/session", () => ({
    requireSessionApi:
        (handler: (req: Request, ctx: unknown) => Promise<Response>) =>
        (req: Request, ctx: Record<string, unknown>) =>
            handler(req, { ...ctx, profile: mocks.profile }),
}));
vi.mock("@/env", () => ({ env: mocks.env }));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => mocks.getGithubClient(),
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        linksFor: (...args: unknown[]) => mocks.linksFor(...args),
    },
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {
        findById: (...args: unknown[]) => mocks.findById(...args),
        openForRepository: (...args: unknown[]) =>
            mocks.openForRepository(...args),
        save: (...args: unknown[]) => mocks.save(...args),
    },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        findById: (...args: unknown[]) => mocks.runFindById(...args),
    },
}));
vi.mock("@/(shared)/lib/repo-setup/setup-writer", () => ({
    advanceRepoSetup: (...args: unknown[]) => mocks.advance(...args),
}));
vi.mock("@/(shared)/lib/repo-setup/setup-adaptation", () => ({
    skipAdaptation: (...args: unknown[]) => mocks.skipAdaptation(...args),
    recheckRepoSetup: (...args: unknown[]) => mocks.recheck(...args),
    settleAdaptationRun: (...args: unknown[]) => mocks.settle(...args),
}));
vi.mock("@/(shared)/lib/repo-setup/setup-pull-request", () => ({
    refreshRepoSetupPullRequest: (_client: unknown, setup: unknown) =>
        Promise.resolve(setup),
}));
vi.mock("@/(shared)/lib/repo-setup/preset-source", () => ({
    PresetUnavailableError: class MockPresetUnavailableError extends Error {},
    loadPreset: (...args: unknown[]) => mocks.loadPreset(...args),
}));
vi.mock("@/(shared)/lib/repo-setup/repo-detection", () => ({
    detectRepository: (...args: unknown[]) => mocks.detect(...args),
}));

const { POST: openSetup } = await import("@/app/(routes)/boards/setup/route");
const { GET: getSetup } = await import(
    "@/app/(routes)/boards/setup/[id]/route"
);
const { POST: retrySetup } = await import(
    "@/app/(routes)/boards/setup/[id]/retry/route"
);
const { POST: mergeSetup } = await import(
    "@/app/(routes)/boards/setup/[id]/merge/route"
);
const { POST: skipSetup } = await import(
    "@/app/(routes)/boards/setup/[id]/skip-adaptation/route"
);
const { GET: detection } = await import(
    "@/app/(routes)/boards/setup/detection/route"
);
const { GET: verify } = await import(
    "@/app/(routes)/boards/setup/verify/route"
);
const { PresetUnavailableError } = await import(
    "@/(shared)/lib/repo-setup/preset-source"
);

const INSTALLATION_ID = 7;
const PULL_REQUEST_NUMBER = 4;
const LIVE_LEASE_MS = 60_000;
const REPOSITORY = "acme/loja";
const SETUP_ID = "acme--loja";

const OPTIONS = {
    name: "Loja",
    baseBranch: "main",
    branchPattern: "feat/{slug}",
    backlogSource: "specs",
    specAuthoring: false,
    adapt: false,
    install: null,
    stages: [
        { key: "analyze", enabled: true, model: "opus", effort: "high" },
        { key: "develop", enabled: true, model: "sonnet", effort: "medium" },
        { key: "pr", enabled: true, model: "haiku", effort: "low" },
    ],
    planApproval: "optional",
    maxReworkLoops: 1,
};

const EMPTY_FACTS = {
    existing: [],
    commandSections: {},
    titled: [],
    skills: [],
};

function clientFor(
    role: GithubRepoRole,
    overrides: Partial<GithubClient> = {}
): GithubClient {
    return {
        getRepositoryInstallation: () =>
            Promise.resolve({ installationId: INSTALLATION_ID }),
        getRepository: () =>
            Promise.resolve({
                id: 10,
                ownerId: 5,
                defaultBranch: "main",
                private: true,
            }),
        getPublicRepositoryIds: () => Promise.resolve(null),
        getCollaboratorRole: () => Promise.resolve(role),
        mergePullRequest: vi.fn(() => Promise.resolve()),
        ...overrides,
    } as unknown as GithubClient;
}

function setupRecord(patch: Record<string, unknown> = {}) {
    return repoSetupMapper.toDTO({
        id: SETUP_ID,
        repository: {
            installationId: INSTALLATION_ID,
            owner: "acme",
            name: "loja",
            fullName: REPOSITORY,
            defaultBranch: "main",
            private: true,
        },
        userId: "p1",
        presetRef: "generic/v1.0.0",
        options: OPTIONS,
        status: "ready",
        createdAt: "2026-12-17T10:00:00.000Z",
        updatedAt: "2026-12-17T10:00:00.000Z",
        ...patch,
    });
}

const plainRequest = () => new Request("http://api.test") as NextRequest;

const jsonRequest = (body: unknown) =>
    new Request("http://api.test/boards/setup", {
        method: "POST",
        body: JSON.stringify(body),
    }) as NextRequest;

const queryRequest = (repository: string | null) =>
    new Request(
        `http://api.test/boards/setup/detection${repository === null ? "" : `?repository=${encodeURIComponent(repository)}`}`
    ) as NextRequest;

const idContext = (id: string) => ({ params: Promise.resolve({ id }) });

const answer = async (response: Response) => ({
    status: response.status,
    body: await response.json(),
});

const errorCode = (code: string, status: number) => ({
    status,
    body: { error: { code } },
});

beforeEach(() => {
    vi.clearAllMocks();
    mocks.env.GITHUB_APP_SLUG = "agent-board";
    mocks.env.BOARD_PRESET_REF = "generic/v1.0.0";
    mocks.getGithubClient.mockReturnValue(clientFor("maintain"));
    mocks.linksFor.mockResolvedValue(new Map());
    mocks.findById.mockResolvedValue(setupRecord());
    mocks.save.mockResolvedValue(undefined);
    mocks.runFindById.mockResolvedValue(null);
    mocks.settle.mockResolvedValue(undefined);
    mocks.skipAdaptation.mockResolvedValue(undefined);
    mocks.loadPreset.mockResolvedValue({
        ref: "generic/v1.0.0",
        manifest: FIXTURE_MANIFEST,
        lock: FIXTURE_LOCK,
        boardTemplate: FIXTURE_BOARD_TEMPLATE,
    });
    mocks.detect.mockResolvedValue({
        hasBoardConfig: false,
        facts: EMPTY_FACTS,
        suggestedInstall: null,
        stackMatchesAgentBoard: false,
    });
});

describe("GET /boards/setup/verify", () => {
    it("rejects a repository that is not owner/name", async () => {
        expect(await answer(await verify(queryRequest("foo")))).toEqual(
            errorCode("VALIDATION_FAILED", HTTP_STATUS.BAD_REQUEST)
        );
    });

    it("offers the install link when the App is not on the repository", async () => {
        mocks.getGithubClient.mockReturnValue(
            clientFor("admin", {
                getRepositoryInstallation: () => Promise.resolve(null),
            })
        );

        const { status, body } = await answer(
            await verify(queryRequest(REPOSITORY))
        );

        expect(status).toBe(HTTP_STATUS.OK);
        expect(body.data).toMatchObject({
            installation: "missing",
            access: null,
        });
        expect(body.data.installUrl).toContain("state=acme%2Floja");
    });

    it("tells admin and maintain apart by who can create the board", async () => {
        mocks.getGithubClient.mockReturnValue(clientFor("admin"));
        const admin = await answer(await verify(queryRequest(REPOSITORY)));
        mocks.getGithubClient.mockReturnValue(clientFor("maintain"));
        const maintain = await answer(await verify(queryRequest(REPOSITORY)));

        expect(admin.body.data.access.canCreateBoard).toBe(true);
        expect(maintain.body.data.access).toMatchObject({
            githubRole: "maintain",
            canCreateBoard: false,
        });
    });

    it("refuses write access with REPO_SETUP_ROLE_TOO_LOW", async () => {
        mocks.getGithubClient.mockReturnValue(clientFor("write"));

        expect(await answer(await verify(queryRequest(REPOSITORY)))).toEqual(
            errorCode("REPO_SETUP_ROLE_TOO_LOW", HTTP_STATUS.FORBIDDEN)
        );
    });

    it("answers 404 for someone without access to the repository", async () => {
        mocks.getGithubClient.mockReturnValue(clientFor("none"));

        expect(await answer(await verify(queryRequest(REPOSITORY)))).toEqual(
            errorCode("GITHUB_REPOSITORY_NOT_ACCESSIBLE", HTTP_STATUS.NOT_FOUND)
        );
    });
});

describe("GET /boards/setup/detection", () => {
    it("answers 503 when BOARD_PRESET_REF is empty", async () => {
        mocks.env.BOARD_PRESET_REF = undefined;

        expect(await answer(await detection(queryRequest(REPOSITORY)))).toEqual(
            errorCode(
                "REPO_SETUP_PRESET_NOT_CONFIGURED",
                HTTP_STATUS.SERVICE_UNAVAILABLE
            )
        );
    });

    it("answers 502 when the preset cannot be read", async () => {
        mocks.loadPreset.mockRejectedValue(new PresetUnavailableError());

        expect(await answer(await detection(queryRequest(REPOSITORY)))).toEqual(
            errorCode("REPO_SETUP_PRESET_UNAVAILABLE", HTTP_STATUS.BAD_GATEWAY)
        );
    });

    it("answers 404 when the App is not installed", async () => {
        mocks.getGithubClient.mockReturnValue(
            clientFor("admin", {
                getRepositoryInstallation: () => Promise.resolve(null),
            })
        );

        expect(await answer(await detection(queryRequest(REPOSITORY)))).toEqual(
            errorCode("GITHUB_REPOSITORY_NOT_ACCESSIBLE", HTTP_STATUS.NOT_FOUND)
        );
    });

    it("answers needs_setup with the open preparation id", async () => {
        mocks.findById.mockResolvedValue(setupRecord({ status: "writing" }));

        const { status, body } = await answer(
            await detection(queryRequest(REPOSITORY))
        );

        expect(status).toBe(HTTP_STATUS.OK);
        expect(body.data).toMatchObject({
            status: "needs_setup",
            presetRef: "generic/v1.0.0",
            setupId: SETUP_ID,
        });
    });

    it("hides a merged preparation behind a null setupId", async () => {
        mocks.findById.mockResolvedValue(setupRecord({ status: "merged" }));

        const { body } = await answer(
            await detection(queryRequest(REPOSITORY))
        );

        expect(body.data.setupId).toBeNull();
    });

    it("answers ready when the repository already has a board.yml", async () => {
        mocks.findById.mockResolvedValue(null);
        mocks.detect.mockResolvedValue({
            hasBoardConfig: true,
            facts: EMPTY_FACTS,
            suggestedInstall: null,
            stackMatchesAgentBoard: false,
        });

        const { body } = await answer(
            await detection(queryRequest(REPOSITORY))
        );

        expect(body.data).toMatchObject({ status: "ready", setupId: null });
    });
});

describe("POST /boards/setup", () => {
    const open = (body: unknown) => openSetup(jsonRequest(body));

    it("rejects a body without options", async () => {
        expect(await answer(await open({ repository: REPOSITORY }))).toEqual(
            errorCode("VALIDATION_FAILED", HTTP_STATUS.BAD_REQUEST)
        );
    });

    it("answers 503 without BOARD_PRESET_REF", async () => {
        mocks.env.BOARD_PRESET_REF = undefined;

        expect(
            await answer(
                await open({ repository: REPOSITORY, options: OPTIONS })
            )
        ).toEqual(
            errorCode(
                "REPO_SETUP_PRESET_NOT_CONFIGURED",
                HTTP_STATUS.SERVICE_UNAVAILABLE
            )
        );
    });

    it("refuses a role below maintain", async () => {
        mocks.getGithubClient.mockReturnValue(clientFor("write"));

        expect(
            await answer(
                await open({ repository: REPOSITORY, options: OPTIONS })
            )
        ).toEqual(errorCode("REPO_SETUP_ROLE_TOO_LOW", HTTP_STATUS.FORBIDDEN));
    });

    it("refuses a repository that already has a board.yml", async () => {
        mocks.detect.mockResolvedValue({
            hasBoardConfig: true,
            facts: EMPTY_FACTS,
            suggestedInstall: null,
            stackMatchesAgentBoard: false,
        });

        expect(
            await answer(
                await open({ repository: REPOSITORY, options: OPTIONS })
            )
        ).toEqual(
            errorCode("REPO_SETUP_ALREADY_CONFIGURED", HTTP_STATUS.CONFLICT)
        );
    });

    it("refuses options that would generate an invalid board.yml", async () => {
        const stages = OPTIONS.stages.map((stage) => ({
            ...stage,
            enabled: false,
        }));

        expect(
            await answer(
                await open({
                    repository: REPOSITORY,
                    options: { ...OPTIONS, stages },
                })
            )
        ).toEqual(
            errorCode(
                "REPO_SETUP_CONFIG_INVALID",
                HTTP_STATUS.UNPROCESSABLE_ENTITY
            )
        );
    });

    it("answers 409 while another preparation is active", async () => {
        mocks.openForRepository.mockResolvedValue("in_progress");

        expect(
            await answer(
                await open({ repository: REPOSITORY, options: OPTIONS })
            )
        ).toEqual(errorCode("REPO_SETUP_IN_PROGRESS", HTTP_STATUS.CONFLICT));
        expect(mocks.after).not.toHaveBeenCalled();
    });

    it("answers 202 with the preparation and schedules the write", async () => {
        mocks.openForRepository.mockResolvedValue(
            setupRecord({ status: "writing" })
        );

        const { status, body } = await answer(
            await open({ repository: REPOSITORY, options: OPTIONS })
        );

        expect(status).toBe(HTTP_STATUS.ACCEPTED);
        expect(body.data).toMatchObject({ id: SETUP_ID, status: "writing" });
        const document = mocks.openForRepository.mock.calls[0]?.[1];
        expect(document).toMatchObject({
            userId: "p1",
            status: "writing",
            branch: "chore/agent-board-setup",
        });
        expect(mocks.after).toHaveBeenCalledTimes(1);
    });

    it("takes the repository from the verified access, not the body", async () => {
        mocks.openForRepository.mockResolvedValue(
            setupRecord({ status: "writing" })
        );

        await open({
            repository: REPOSITORY,
            options: OPTIONS,
            installationId: 999,
        });

        expect(mocks.openForRepository.mock.calls[0]?.[0]).toBe(SETUP_ID);
        expect(
            mocks.openForRepository.mock.calls[0]?.[1].repository.installationId
        ).toBe(INSTALLATION_ID);
    });
});

describe("GET /boards/setup/[id]", () => {
    it("answers 404 for an unknown preparation", async () => {
        mocks.findById.mockResolvedValue(null);

        expect(
            await answer(
                await getSetup(plainRequest(), idContext("x") as never)
            )
        ).toEqual(errorCode("REPO_SETUP_NOT_FOUND", HTTP_STATUS.NOT_FOUND));
    });

    it("answers 404 when the caller lost access to the repository", async () => {
        mocks.getGithubClient.mockReturnValue(clientFor("none"));

        expect(
            await answer(
                await getSetup(plainRequest(), idContext(SETUP_ID) as never)
            )
        ).toEqual(
            errorCode("GITHUB_REPOSITORY_NOT_ACCESSIBLE", HTTP_STATUS.NOT_FOUND)
        );
        expect(mocks.settle).not.toHaveBeenCalled();
    });

    it("refuses a caller who dropped below maintain", async () => {
        mocks.getGithubClient.mockReturnValue(clientFor("write"));

        expect(
            await answer(
                await getSetup(plainRequest(), idContext(SETUP_ID) as never)
            )
        ).toEqual(errorCode("REPO_SETUP_ROLE_TOO_LOW", HTTP_STATUS.FORBIDDEN));
    });

    it("resumes the write when the lease has lapsed", async () => {
        mocks.findById.mockResolvedValue(
            setupRecord({
                status: "writing",
                leaseUntil: "2026-01-01T00:00:00.000Z",
            })
        );

        await getSetup(plainRequest(), idContext(SETUP_ID) as never);

        expect(mocks.after).toHaveBeenCalledTimes(1);
    });

    it("leaves a live lease alone", async () => {
        mocks.findById.mockResolvedValue(
            setupRecord({
                status: "writing",
                leaseUntil: new Date(Date.now() + LIVE_LEASE_MS).toISOString(),
            })
        );

        await getSetup(plainRequest(), idContext(SETUP_ID) as never);

        expect(mocks.after).not.toHaveBeenCalled();
    });

    it("settles the adaptation run and reports whether a runner took it", async () => {
        mocks.findById.mockResolvedValue(
            setupRecord({ status: "adapting", runId: "r1" })
        );
        mocks.runFindById.mockResolvedValue({
            queuedAt: "2026-12-17T10:00:00.000Z",
            runnerId: null,
        });

        const { status, body } = await answer(
            await getSetup(plainRequest(), idContext(SETUP_ID) as never)
        );

        expect(status).toBe(HTTP_STATUS.OK);
        expect(mocks.settle).toHaveBeenCalledTimes(1);
        expect(body.data.adaptation).toEqual({
            queuedAt: "2026-12-17T10:00:00.000Z",
            claimed: false,
        });
    });
});

describe("POST /boards/setup/[id]/merge", () => {
    const merge = () =>
        mergeSetup(plainRequest(), idContext(SETUP_ID) as never);

    it("answers 409 outside the ready status", async () => {
        mocks.findById.mockResolvedValue(setupRecord({ status: "writing" }));

        expect(await answer(await merge())).toEqual(
            errorCode("REPO_SETUP_NOT_READY", HTTP_STATUS.CONFLICT)
        );
        expect(mocks.save).not.toHaveBeenCalled();
    });

    it("lets maintain merge the pull request at the checked sha", async () => {
        const mergePullRequest = vi.fn(() => Promise.resolve({ sha: "abc" }));
        mocks.getGithubClient.mockReturnValue(
            clientFor("maintain", { mergePullRequest })
        );
        mocks.findById
            .mockResolvedValueOnce(
                setupRecord({
                    status: "ready",
                    headSha: "abc",
                    pullRequest: {
                        number: PULL_REQUEST_NUMBER,
                        url: "https://x/4",
                        draft: false,
                    },
                })
            )
            .mockResolvedValueOnce(setupRecord({ status: "merged" }));

        const { status, body } = await answer(await merge());

        expect(status).toBe(HTTP_STATUS.OK);
        expect(body.data.status).toBe("merged");
        expect(mergePullRequest).toHaveBeenCalledWith(
            { installationId: INSTALLATION_ID, owner: "acme", name: "loja" },
            PULL_REQUEST_NUMBER,
            { sha: "abc", method: "squash" }
        );
        expect(mocks.save).toHaveBeenCalledWith(
            SETUP_ID,
            { status: "merged" },
            expect.any(Date)
        );
    });

    it("does not merge for a caller below maintain", async () => {
        const mergePullRequest = vi.fn();
        mocks.getGithubClient.mockReturnValue(
            clientFor("write", { mergePullRequest })
        );

        expect(await answer(await merge())).toEqual(
            errorCode("REPO_SETUP_ROLE_TOO_LOW", HTTP_STATUS.FORBIDDEN)
        );
        expect(mergePullRequest).not.toHaveBeenCalled();
    });
});

describe("POST /boards/setup/[id]/retry", () => {
    const retry = () =>
        retrySetup(plainRequest(), idContext(SETUP_ID) as never);

    it.each(["writing", "ready", "merged", "adapting"])(
        "answers 409 from %s",
        async (status) => {
            mocks.findById.mockResolvedValue(setupRecord({ status }));

            expect(await answer(await retry())).toEqual(
                errorCode("REPO_SETUP_NOT_READY", HTTP_STATUS.CONFLICT)
            );
        }
    );

    it.each(["failed", "check_failed"])(
        "reopens the write from %s and clears the failure",
        async (status) => {
            mocks.findById.mockResolvedValue(
                setupRecord({
                    status,
                    failure: { code: "GITHUB_UNAVAILABLE", detail: null },
                })
            );

            const result = await answer(await retry());

            expect(result.status).toBe(HTTP_STATUS.ACCEPTED);
            expect(mocks.save).toHaveBeenCalledWith(
                SETUP_ID,
                { status: "writing", failure: null, leaseUntil: null },
                expect.any(Date)
            );
            expect(mocks.after).toHaveBeenCalledTimes(1);
        }
    );
});

describe("POST /boards/setup/[id]/skip-adaptation", () => {
    const skip = () => skipSetup(plainRequest(), idContext(SETUP_ID) as never);

    it("skips an adaptation in progress and rechecks afterwards", async () => {
        mocks.findById.mockResolvedValue(
            setupRecord({ status: "adapting", runId: "r1" })
        );

        const { status } = await answer(await skip());

        expect(status).toBe(HTTP_STATUS.ACCEPTED);
        expect(mocks.skipAdaptation).toHaveBeenCalledWith(
            expect.objectContaining({ id: SETUP_ID }),
            { userId: "p1", login: "octo" },
            expect.any(Date)
        );
        expect(mocks.after).toHaveBeenCalledTimes(1);
    });

    it("accepts a failed adaptation", async () => {
        mocks.findById.mockResolvedValue(
            setupRecord({
                status: "failed",
                failure: { code: "REPO_SETUP_ADAPTATION_FAILED", detail: null },
            })
        );

        expect((await answer(await skip())).status).toBe(HTTP_STATUS.ACCEPTED);
    });

    it("refuses a failure that is not the adaptation", async () => {
        mocks.findById.mockResolvedValue(
            setupRecord({
                status: "failed",
                failure: { code: "GITHUB_UNAVAILABLE", detail: null },
            })
        );

        expect(await answer(await skip())).toEqual(
            errorCode("REPO_SETUP_NOT_READY", HTTP_STATUS.CONFLICT)
        );
        expect(mocks.skipAdaptation).not.toHaveBeenCalled();
    });

    it("refuses a preparation that is already ready", async () => {
        expect(await answer(await skip())).toEqual(
            errorCode("REPO_SETUP_NOT_READY", HTTP_STATUS.CONFLICT)
        );
    });
});
