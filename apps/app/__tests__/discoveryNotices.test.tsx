import { globalTranslations } from "@repo/internationalization/translations/global";
import type { DiscoveryDetailDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DiscoveryNotices } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DiscoveryNotices";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.discoveries.detail;

const discovery = (
    overrides: Partial<DiscoveryDetailDTO> = {}
): DiscoveryDetailDTO => ({
    id: "d1",
    boardId: "b1",
    status: "failed",
    endReason: "agent",
    sources: ["code"],
    focus: "product",
    context: "",
    count: 5,
    counts: { proposals: 0, pending: 0, accepted: 0, discarded: 0 },
    requestedExecutor: "auto",
    requestedByLogin: "octo",
    createdAt: "2026-11-30T12:00:00.000Z",
    startedAt: null,
    finishedAt: "2026-11-30T12:01:00.000Z",
    failureSummary: null,
    proposals: [],
    ...overrides,
});

afterEach(cleanup);

describe("DiscoveryNotices", () => {
    it("asks to update the runner when an outdated runner refused the discovery", () => {
        render(
            <DiscoveryNotices
                boardsDictionary={boardsDictionary}
                discovery={discovery({ endReason: "runner_outdated" })}
            />
        );

        const alert = screen.getByRole("alert");
        expect(alert.textContent).toContain(copy.failedTitle);
        expect(alert.textContent).toContain(copy.failed.runner_outdated);
        expect(alert.textContent).toContain("pnpm --filter runner install-bin");
    });

    it("shows the summary the agent left below the reason", () => {
        render(
            <DiscoveryNotices
                boardsDictionary={boardsDictionary}
                discovery={discovery({
                    failureSummary: "### /spec falhou\nO backlog não abriu.",
                })}
            />
        );

        const alert = screen.getByRole("alert");
        expect(alert.textContent).toContain(copy.failed.agent);
        expect(alert.textContent).toContain("O backlog não abriu.");
    });

    it("falls back to the agent reason when the run has no end reason", () => {
        render(
            <DiscoveryNotices
                boardsDictionary={boardsDictionary}
                discovery={discovery({ endReason: null })}
            />
        );

        expect(screen.getByRole("alert").textContent).toContain(
            copy.failed.agent
        );
    });

    it("says nothing about a failure while the discovery runs", () => {
        render(
            <DiscoveryNotices
                boardsDictionary={boardsDictionary}
                discovery={discovery({ status: "running", endReason: null })}
            />
        );

        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.getByText(copy.waiting)).toBeTruthy();
    });
});
