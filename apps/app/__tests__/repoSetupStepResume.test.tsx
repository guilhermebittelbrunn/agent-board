import { globalTranslations } from "@repo/internationalization/translations/global";
import type { RepoSetupDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { detectionFixture } from "./fixtures/repoSetupDetection";

const { findByIdMock } = vi.hoisted(() => ({ findByIdMock: vi.fn() }));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        repoSetup: {
            findById: (...args: unknown[]) => findByIdMock(...args),
        },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));

const { RepoSetupStep } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepoSetupStep"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const prepareCopy = boardsDictionary.wizard.prepare;
const OPEN_PR_LABEL = /Abrir PR/;

const setupFixture = (status: RepoSetupDTO["status"]): RepoSetupDTO => ({
    id: "acme--loja",
    repository: {
        installationId: 1,
        owner: "acme",
        name: "loja",
        fullName: "acme/loja",
        defaultBranch: "main",
        private: false,
    },
    presetRef: "generic/v1.0.0",
    status,
    progress: { step: "skills", skillsDone: 2, skillsTotal: 5 },
    branch: "chore/agent-board-setup",
    baseBranch: "main",
    commitSha: null,
    pullRequest: null,
    checkProblems: [],
    failure: null,
    counts: { created: 0, sections: 0, kept: 0, skills: 0 },
    adaptation: { queuedAt: null, claimed: false },
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-17T10:00:00.000Z",
});

afterEach(() => {
    cleanup();
    findByIdMock.mockReset();
});

const renderStep = (setupId: string | null) =>
    render(
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { queries: { retry: false } },
                })
            }
        >
            <RepoSetupStep
                boardsDictionary={boardsDictionary}
                detection={detectionFixture({ setupId })}
                onBack={vi.fn()}
                onMerged={vi.fn()}
            />
        </QueryClientProvider>
    );

describe("RepoSetupStep resuming a preparation", () => {
    it("opens the progress instead of the form when the repository has an open preparation", async () => {
        findByIdMock.mockResolvedValue(setupFixture("writing"));

        renderStep("acme--loja");

        expect(
            await screen.findByText(prepareCopy.progress.title)
        ).toBeTruthy();
        expect(findByIdMock).toHaveBeenCalledWith("acme--loja");
        expect(
            screen.queryByRole("button", { name: OPEN_PR_LABEL })
        ).toBeNull();
    });

    it("shows the form and never reads a preparation when none is open", () => {
        renderStep(null);

        expect(
            screen.getByRole("button", { name: OPEN_PR_LABEL })
        ).toBeTruthy();
        expect(findByIdMock).not.toHaveBeenCalled();
    });
});
