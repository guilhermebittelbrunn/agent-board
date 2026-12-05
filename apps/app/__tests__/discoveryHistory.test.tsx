import { globalTranslations } from "@repo/internationalization/translations/global";
import type { DiscoveryDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DiscoveryHistory } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DiscoveryHistory";

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (iso: string) => `em ${iso}`,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.discoveries;

const discovery = (overrides: Partial<DiscoveryDTO> = {}): DiscoveryDTO => ({
    id: "d1",
    boardId: "b1",
    status: "done",
    endReason: "agent",
    sources: ["code"],
    focus: "product",
    context: "",
    count: 5,
    counts: { proposals: 5, pending: 2, accepted: 2, discarded: 1 },
    requestedExecutor: "auto",
    requestedByLogin: "octo",
    createdAt: "2026-11-30T12:00:00.000Z",
    startedAt: null,
    finishedAt: null,
    failureSummary: null,
    ...overrides,
});

const draw = (discoveries: DiscoveryDTO[]) =>
    render(
        <DiscoveryHistory
            boardsDictionary={boardsDictionary}
            discoveries={discoveries}
            discoveryUrl={(id) => `/boards/b1/discoveries/${id}`}
        />
    );

afterEach(cleanup);

describe("DiscoveryHistory", () => {
    it("shows the empty copy when the board has no discovery", () => {
        draw([]);

        expect(screen.getByText(copy.history.empty)).toBeTruthy();
        expect(screen.queryByRole("link")).toBeNull();
    });

    it("links a finished discovery and shows how many proposals wait for a decision", () => {
        draw([discovery()]);

        const link = screen.getByRole("link");

        expect(link.getAttribute("href")).toBe("/boards/b1/discoveries/d1");
        expect(link.textContent).toContain("2 para decidir");
    });

    it("keeps a live discovery without a link and badges it as running", () => {
        draw([
            discovery({
                id: "d2",
                status: "running",
                counts: { proposals: 0, pending: 0, accepted: 0, discarded: 0 },
            }),
        ]);

        expect(screen.queryByRole("link")).toBeNull();
        expect(screen.getByText(copy.status.running)).toBeTruthy();
        expect(screen.getByText(copy.history.now)).toBeTruthy();
    });

    it("marks a failed discovery with no proposals as failed", () => {
        draw([
            discovery({
                status: "failed",
                counts: { proposals: 0, pending: 0, accepted: 0, discarded: 0 },
            }),
        ]);

        expect(screen.getByText(copy.status.failed)).toBeTruthy();
    });

    it("keeps the order it was given, newest first", () => {
        draw([
            discovery({ id: "new", createdAt: "2026-11-30T12:00:00.000Z" }),
            discovery({ id: "old", createdAt: "2026-11-29T12:00:00.000Z" }),
        ]);

        expect(
            screen.getAllByRole("link").map((link) => link.getAttribute("href"))
        ).toEqual(["/boards/b1/discoveries/new", "/boards/b1/discoveries/old"]);
    });
});
