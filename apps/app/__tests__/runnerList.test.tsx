import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    parseBoardConfig,
    RUNNER_HEALTH_ISSUES,
    type RunnerHealth,
} from "@repo/kanban-contract";
import type { RunnerDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunnerList } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerList";

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => value,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const parsedConfig = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [{ key: "analyze", column: "Análise", command: "/analyze" }],
});
if (!parsedConfig.success) {
    throw new Error("invalid config");
}

const runner = (id: string): RunnerDTO => ({
    id,
    name: "Guilhermes-MacBook-Air",
    online: true,
    lastSeenAt: "2026-11-27T21:00:00.000Z",
    createdAt: "2026-11-27T20:48:57.000Z",
    tokenLast4: "uIOY",
    version: null,
    kinds: ["card", "discovery"],
    health: null,
    slots: 1,
    currentRuns: [],
});

afterEach(cleanup);

/** A health line with commands is split by its `<code>` spans, so it is matched as a whole. */
const lineOf = (text: string) => (_: string, element: Element | null) =>
    ["LI", "P"].includes(element?.tagName ?? "") &&
    element?.textContent === text.replaceAll("`", "");

describe("RunnerList", () => {
    it("tells apart two runners of the same machine by their short id", () => {
        render(
            <RunnerList
                board={{ id: "b", config: parsedConfig.data }}
                boardsDictionary={boardsDictionary}
                canRevoke
                onRevoke={() => null}
                runners={[
                    runner("c704GbOe9oebmZLd5h4r"),
                    runner("1weWj1eeIM1sJUvCx5bD"),
                ]}
            />
        );

        expect(screen.getByText("id c704Gb")).toBeTruthy();
        expect(screen.getByText("id 1weWj1")).toBeTruthy();
        expect(
            screen.getByRole("button", {
                name: "Revogar o runner Guilhermes-MacBook-Air (id 1weWj1)",
            })
        ).toBeTruthy();
    });

    describe("slots", () => {
        const run = (slug: string) => ({
            kind: "card" as const,
            boardId: "b",
            boardName: "acme/app",
            cardId: `b__${slug}`,
            slug,
            stageKey: "analyze",
        });
        const show = (overrides: Partial<RunnerDTO>) =>
            render(
                <RunnerList
                    board={{ id: "b", config: parsedConfig.data }}
                    boardsDictionary={boardsDictionary}
                    canRevoke
                    onRevoke={() => null}
                    runners={[{ ...runner("r1"), ...overrides }]}
                />
            );

        it("shows the occupancy and one line per run for a runner with several slots", () => {
            show({ slots: 3, currentRuns: [run("alpha"), run("beta")] });

            expect(screen.getByText("2 de 3 vagas ocupadas")).toBeTruthy();
            expect(
                screen.getByText("Ocupado com alpha · Análise")
            ).toBeTruthy();
            expect(screen.getByText("Ocupado com beta · Análise")).toBeTruthy();
        });

        it("labels an audit run with the audit copy, not a card slug", () => {
            show({
                currentRuns: [
                    {
                        kind: "audit",
                        boardId: "b",
                        boardName: "acme/app",
                        cardId: "a1",
                        slug: "",
                        stageKey: "spec",
                    },
                ],
            });

            expect(
                screen.getByText("Ocupado com a auditoria do backlog")
            ).toBeTruthy();
        });

        it("shows zero occupied slots for an idle online runner with several slots", () => {
            show({ slots: 2 });

            expect(screen.getByText("0 de 2 vagas ocupadas")).toBeTruthy();
            expect(
                screen.getByText(boardsDictionary.credentials.runners.idle)
            ).toBeTruthy();
        });

        it("leaves out the occupancy line for a runner with one slot", () => {
            show({ slots: 1, currentRuns: [run("alpha")] });

            expect(
                screen.queryByText((text) => text.includes("vagas ocupadas"))
            ).toBeNull();
            expect(
                screen.getByText("Ocupado com alpha · Análise")
            ).toBeTruthy();
        });
    });

    describe("health", () => {
        const health = (
            overrides: Partial<RunnerHealth> = {}
        ): RunnerHealth => ({
            claude: { installed: true, version: "2.1.321" },
            login: {
                status: "valid",
                kind: "long_lived_token",
                expiresAt: null,
            },
            git: { installed: true, version: "git" },
            gh: { installed: true, authenticated: true },
            node: { version: "v22" },
            ...overrides,
        });
        const copy = boardsDictionary.credentials.runners.health;

        const show = (overrides: Partial<RunnerDTO>) =>
            render(
                <RunnerList
                    board={{ id: "b", config: parsedConfig.data }}
                    boardsDictionary={boardsDictionary}
                    canRevoke
                    onRevoke={() => null}
                    runners={[{ ...runner("r1"), ...overrides }]}
                />
            );

        it("shows Ready for a runner with a long-lived token and no lines", () => {
            show({ health: health() });

            expect(screen.getByText(copy.ready)).toBeTruthy();
            expect(screen.queryByText(copy.blocked)).toBeNull();
            expect(screen.queryByText(lineOf(copy.unknown))).toBeNull();
        });

        it("shows Not ready and the invalid login line", () => {
            show({
                health: health({
                    login: { status: "invalid", kind: "none", expiresAt: null },
                }),
            });

            expect(screen.getByText(copy.blocked)).toBeTruthy();
            expect(
                screen.getByText(lineOf(copy.issues.login_invalid))
            ).toBeTruthy();
        });

        it("warns about an interactive login with its date and still shows Ready", () => {
            show({
                health: health({
                    login: {
                        status: "valid",
                        kind: "interactive",
                        expiresAt: "2099-12-11T07:15:31.364Z",
                    },
                }),
            });

            expect(screen.getByText(copy.ready)).toBeTruthy();
            expect(
                screen.getByText(
                    lineOf(
                        copy.issues.login_interactive.replace(
                            "{date}",
                            "2099-12-11T07:15:31.364Z"
                        )
                    )
                )
            ).toBeTruthy();
        });

        it("warns about an interactive login without a date, with no empty date in the text", () => {
            show({
                health: health({
                    login: {
                        status: "valid",
                        kind: "interactive",
                        expiresAt: null,
                    },
                }),
            });

            expect(screen.getByText(copy.ready)).toBeTruthy();
            expect(
                screen.getByText(lineOf(copy.loginInteractiveUndated))
            ).toBeTruthy();
            expect(copy.loginInteractiveUndated.includes("{date}")).toBe(false);
        });

        it("says an older runner does not report and shows no health badge", () => {
            show({ health: null });

            expect(screen.getByText(lineOf(copy.unknown))).toBeTruthy();
            expect(screen.queryByText(copy.ready)).toBeNull();
            expect(screen.queryByText(copy.blocked)).toBeNull();
        });

        it("shows no health for an offline runner", () => {
            show({
                online: false,
                health: health({
                    login: { status: "invalid", kind: "none", expiresAt: null },
                }),
            });

            expect(screen.queryByText(copy.blocked)).toBeNull();
            expect(
                screen.queryByText(lineOf(copy.issues.login_invalid))
            ).toBeNull();
            expect(screen.queryByText(lineOf(copy.unknown))).toBeNull();
        });

        it("has copy for every issue the contract can list", () => {
            for (const issue of RUNNER_HEALTH_ISSUES) {
                expect(copy.issues[issue].length).toBeGreaterThan(0);
            }
        });
    });
});
