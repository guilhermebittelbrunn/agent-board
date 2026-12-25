import { globalTranslations } from "@repo/internationalization/translations/global";
import type { RepoSetupDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { RepoSetupProgress } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepoSetupProgress"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.wizard.prepare.progress;
const MINUTE_MS = 60_000;
const THREE_MINUTES_MS = 180_000;
const TEN_MINUTES_MS = 600_000;

const setupFixture = (overrides: Partial<RepoSetupDTO> = {}): RepoSetupDTO => ({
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
    status: "adapting",
    progress: { step: "pullRequest", skillsDone: 0, skillsTotal: 0 },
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
    ...overrides,
});

const queuedAgo = (ms: number) => new Date(Date.now() - ms).toISOString();

const renderProgress = (setup: RepoSetupDTO) =>
    render(
        <QueryClientProvider client={new QueryClient()}>
            <RepoSetupProgress
                boardsDictionary={boardsDictionary}
                onBack={vi.fn()}
                onContinue={vi.fn()}
                setup={setup}
            />
        </QueryClientProvider>
    );

afterEach(cleanup);

describe("RepoSetupProgress adaptation", () => {
    it("offers to skip only after two minutes with no runner on the run", () => {
        renderProgress(
            setupFixture({
                adaptation: {
                    queuedAt: queuedAgo(MINUTE_MS),
                    claimed: false,
                },
            })
        );

        expect(screen.queryByText(copy.skipAdaptation)).toBeNull();
        cleanup();

        renderProgress(
            setupFixture({
                adaptation: {
                    queuedAt: queuedAgo(THREE_MINUTES_MS),
                    claimed: false,
                },
            })
        );

        expect(screen.getByText(copy.skipAdaptation)).toBeTruthy();
        expect(screen.getByText(copy.noRunner)).toBeTruthy();
    });

    it("shows the no-runner notice by itself once two minutes pass", () => {
        vi.useFakeTimers();
        try {
            renderProgress(
                setupFixture({
                    adaptation: {
                        queuedAt: queuedAgo(MINUTE_MS),
                        claimed: false,
                    },
                })
            );
            expect(screen.queryByText(copy.skipAdaptation)).toBeNull();

            act(() => {
                vi.advanceTimersByTime(THREE_MINUTES_MS);
            });

            expect(screen.getByText(copy.skipAdaptation)).toBeTruthy();
        } finally {
            vi.useRealTimers();
        }
    });

    it("does not offer it while a runner is on the run", () => {
        renderProgress(
            setupFixture({
                adaptation: {
                    queuedAt: queuedAgo(TEN_MINUTES_MS),
                    claimed: true,
                },
            })
        );

        expect(screen.queryByText(copy.skipAdaptation)).toBeNull();
    });

    it("always offers it when the adaptation failed, and not for another failure", () => {
        renderProgress(
            setupFixture({
                status: "failed",
                failure: {
                    code: "REPO_SETUP_ADAPTATION_FAILED",
                    detail: null,
                },
            })
        );

        expect(screen.getByText(copy.skipAdaptation)).toBeTruthy();
        cleanup();

        renderProgress(
            setupFixture({
                status: "failed",
                failure: { code: "GITHUB_UNAVAILABLE", detail: null },
            })
        );

        expect(screen.queryByText(copy.skipAdaptation)).toBeNull();
    });
});

describe("RepoSetupProgress timer drift", () => {
    it("still shows the notice when the timer fires a couple of milliseconds before the deadline by the wall clock", () => {
        vi.useFakeTimers();
        try {
            renderProgress(
                setupFixture({
                    adaptation: {
                        queuedAt: queuedAgo(MINUTE_MS),
                        claimed: false,
                    },
                })
            );
            vi.setSystemTime(Date.now() - 2);

            act(() => {
                vi.advanceTimersByTime(MINUTE_MS);
            });
            act(() => {
                vi.advanceTimersByTime(10);
            });

            expect(screen.getByText(copy.skipAdaptation)).toBeTruthy();
        } finally {
            vi.useRealTimers();
        }
    });
});

describe("RepoSetupProgress timer cleanup", () => {
    it("does not offer to skip when a runner claims the run before the deadline", () => {
        vi.useFakeTimers();
        try {
            const queuedAt = queuedAgo(MINUTE_MS);
            const view = renderProgress(
                setupFixture({ adaptation: { queuedAt, claimed: false } })
            );

            view.rerender(
                <QueryClientProvider client={new QueryClient()}>
                    <RepoSetupProgress
                        boardsDictionary={boardsDictionary}
                        onBack={vi.fn()}
                        onContinue={vi.fn()}
                        setup={setupFixture({
                            adaptation: { queuedAt, claimed: true },
                        })}
                    />
                </QueryClientProvider>
            );
            act(() => {
                vi.advanceTimersByTime(THREE_MINUTES_MS);
            });

            expect(screen.queryByText(copy.skipAdaptation)).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it("clears the pending timer when a runner claims the run", () => {
        vi.useFakeTimers();
        try {
            const queuedAt = queuedAgo(MINUTE_MS);
            const view = renderProgress(
                setupFixture({ adaptation: { queuedAt, claimed: false } })
            );
            expect(vi.getTimerCount()).toBe(1);

            view.rerender(
                <QueryClientProvider client={new QueryClient()}>
                    <RepoSetupProgress
                        boardsDictionary={boardsDictionary}
                        onBack={vi.fn()}
                        onContinue={vi.fn()}
                        setup={setupFixture({
                            adaptation: { queuedAt, claimed: true },
                        })}
                    />
                </QueryClientProvider>
            );

            expect(vi.getTimerCount()).toBe(0);
        } finally {
            vi.useRealTimers();
        }
    });

    it("does not keep rescheduling when the queue date is invalid", () => {
        vi.useFakeTimers();
        try {
            renderProgress(
                setupFixture({
                    adaptation: { queuedAt: "not-a-date", claimed: false },
                })
            );
            act(() => {
                vi.advanceTimersByTime(MINUTE_MS);
            });

            expect(vi.getTimerCount()).toBe(0);
            expect(screen.queryByText(copy.skipAdaptation)).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });
});
