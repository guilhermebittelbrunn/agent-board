import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CycleDTO, DiscoveryDetailDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CycleSummary } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleSummary";
import { DiscoveryDetailHeader } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DiscoveryDetailHeader";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const liveRegionText = (container: HTMLElement) =>
    container.querySelector('[aria-live="polite"]')?.textContent ?? null;

afterEach(cleanup);

describe("live status regions", () => {
    const discovery = (overrides: Partial<DiscoveryDetailDTO>) =>
        ({
            status: "running",
            counts: { pending: 0, accepted: 0, discarded: 0 },
            proposals: [],
            sources: ["repository"],
            focus: [],
            createdAt: "2026-12-02T10:00:00.000Z",
            ...overrides,
        }) as unknown as DiscoveryDetailDTO;

    it("follows the discovery from researching to waiting for a decision", () => {
        const { container, rerender } = render(
            <DiscoveryDetailHeader
                backUrl="/boards/b/discoveries"
                boardsDictionary={boardsDictionary}
                discovery={discovery({})}
            />
        );
        expect(liveRegionText(container)).toBe(
            boardsDictionary.discoveries.status.running
        );

        rerender(
            <DiscoveryDetailHeader
                backUrl="/boards/b/discoveries"
                boardsDictionary={boardsDictionary}
                discovery={discovery({
                    status: "done",
                    counts: { pending: 2, accepted: 0, discarded: 0 },
                } as Partial<DiscoveryDetailDTO>)}
            />
        );
        expect(liveRegionText(container)).toBe("2 para decidir");
    });

    it("reads the cycle counter as it is drawn", () => {
        const cycle = {
            status: "running",
            endReason: null,
            options: {
                concurrency: 1,
                until: "done",
                requestedExecutor: "auto",
            },
            executorPlan: [],
            items: [{}, {}, {}],
            startedByLogin: "octo",
            stoppedByLogin: null,
            startedAt: "2026-12-02T10:00:00.000Z",
            finishedAt: null,
            createdAt: "2026-12-02T10:00:00.000Z",
        } as unknown as CycleDTO;

        const { container } = render(
            <CycleSummary
                boardsDictionary={boardsDictionary}
                canControl={false}
                config={{ stages: [] }}
                counters={{
                    pullRequests: 0,
                    done: 1,
                    decisions: 0,
                    review: 0,
                    elapsedMs: null,
                }}
                cycle={cycle}
                isPausePending={false}
                onPause={vi.fn()}
                onResume={vi.fn()}
                onStop={vi.fn()}
                pauseState={null}
            />
        );

        expect(liveRegionText(container)).toBe(
            `1 / 3 ${boardsDictionary.cycles.detail.counters.done}`
        );
    });

    describe("origin of the cycle", () => {
        const cycleOf = (origin: "manual" | "schedule") =>
            ({
                status: "running",
                origin,
                endReason: null,
                options: {
                    concurrency: 1,
                    until: "done",
                    requestedExecutor: "auto",
                },
                executorPlan: [],
                items: [],
                startedByLogin: "octo",
                stoppedByLogin: null,
                startedAt: "2026-12-02T10:00:00.000Z",
                finishedAt: null,
                createdAt: "2026-12-02T10:00:00.000Z",
            }) as unknown as CycleDTO;

        const drawSummary = (cycle: CycleDTO) =>
            render(
                <CycleSummary
                    boardsDictionary={boardsDictionary}
                    canControl={false}
                    config={{ stages: [] }}
                    counters={{
                        pullRequests: 0,
                        done: 0,
                        decisions: 0,
                        review: 0,
                        elapsedMs: null,
                    }}
                    cycle={cycle}
                    isPausePending={false}
                    onPause={vi.fn()}
                    onResume={vi.fn()}
                    onStop={vi.fn()}
                    pauseState={null}
                />
            );

        it("names the schedule and its owner when the cycle came from the schedule", () => {
            drawSummary(cycleOf("schedule"));

            expect(
                screen.getByText("Iniciado pela agenda de @octo")
            ).toBeTruthy();
        });

        it("says nothing about the schedule on a manual cycle", () => {
            drawSummary(cycleOf("manual"));

            expect(
                screen.queryByText("Iniciado pela agenda de @octo")
            ).toBeNull();
        });
    });
});
