import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardFlowMetricsDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const alerts = vi.hoisted(() => ({
    successAlert: vi.fn(),
    errorAlert: vi.fn(),
}));

vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => alerts,
}));

const { FlowDeliveries } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/FlowDeliveries"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.metrics.deliveries;

const delivery = (
    overrides: Partial<BoardFlowMetricsDTO["deliveries"][number]> = {}
): BoardFlowMetricsDTO["deliveries"][number] => ({
    cardId: "b1__notes",
    slug: "notes",
    title: "Notas da entrega",
    deliveredAt: "2026-12-15T18:20:00.000Z",
    pullRequest: {
        number: 84,
        url: "https://github.com/o/r/pull/84",
        merged: true,
    },
    doneBySync: false,
    observation: "A página passa a listar o que saiu.",
    reverted: false,
    ...overrides,
});

function draw(
    deliveries: BoardFlowMetricsDTO["deliveries"],
    deliveriesTruncated = false
) {
    render(
        <FlowDeliveries
            boardId="b1"
            boardsDictionary={boardsDictionary}
            metrics={{ deliveries, deliveriesTruncated } as BoardFlowMetricsDTO}
            range={{ from: "10 de dez.", to: "16 de dez." }}
        />
    );
}

const CARD_HREF = /boards\/b1\/.*notes/;
const PR_LINK = /Abrir a PR/;
const writeText = vi.fn();

beforeEach(() => {
    alerts.successAlert.mockReset();
    alerts.errorAlert.mockReset();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
    });
});
afterEach(cleanup);

describe("FlowDeliveries", () => {
    it("marks a reverted delivery on the list and in the copied markdown", () => {
        draw([delivery({ reverted: true })]);

        expect(screen.getByText(copy.reverted)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: copy.copy }));
        expect(writeText.mock.calls[0][0]).toContain(copy.revertedNote);
    });

    it("links the title to the card and the PR to GitHub in a new tab", () => {
        draw([delivery()]);

        const title = screen.getByRole("link", { name: "Notas da entrega" });
        expect(title.getAttribute("href")).toMatch(CARD_HREF);
        const pr = screen.getByRole("link", {
            name: "Abrir a PR #84 no GitHub",
        });
        expect(pr.getAttribute("href")).toBe("https://github.com/o/r/pull/84");
        expect(pr.getAttribute("target")).toBe("_blank");
        expect(pr.getAttribute("rel")).toBe("noreferrer");
        expect(
            screen.getByText("A página passa a listar o que saiu.")
        ).toBeTruthy();
    });

    it("says why there is no PR link and when there is no observation", () => {
        draw([
            delivery({
                cardId: "b1__sync",
                slug: "sync",
                title: "Sync",
                pullRequest: null,
                doneBySync: true,
                observation: null,
            }),
            delivery({
                cardId: "b1__hand",
                slug: "hand",
                title: "Hand",
                pullRequest: null,
                observation: null,
            }),
        ]);

        expect(screen.getByText(copy.doneBySync)).toBeTruthy();
        expect(screen.getByText(copy.noPullRequest)).toBeTruthy();
        expect(screen.getAllByText(copy.noObservation)).toHaveLength(2);
        expect(screen.queryByRole("link", { name: PR_LINK })).toBeNull();
    });

    it("copies the markdown of the list and confirms with a toast", async () => {
        draw([
            delivery(),
            delivery({
                cardId: "b1__b",
                slug: "b",
                title: "Corrige *negrito*",
                observation: null,
            }),
        ]);

        fireEvent.click(screen.getByRole("button", { name: copy.copy }));
        await vi.waitFor(() => expect(alerts.successAlert).toHaveBeenCalled());

        expect(writeText).toHaveBeenCalledWith(
            [
                "## Entregas de 10 de dez. a 16 de dez.",
                "",
                "- **Notas da entrega** ([#84](https://github.com/o/r/pull/84)): A página passa a listar o que saiu.",
                "- **Corrige \\*negrito\\*** ([#84](https://github.com/o/r/pull/84))",
            ].join("\n")
        );
        expect(alerts.successAlert).toHaveBeenCalledWith(copy.copied);
    });

    it("shows the error toast when the clipboard refuses", async () => {
        writeText.mockRejectedValue(new Error("denied"));
        draw([delivery()]);

        fireEvent.click(screen.getByRole("button", { name: copy.copy }));
        await vi.waitFor(() => expect(alerts.errorAlert).toHaveBeenCalled());

        expect(alerts.errorAlert).toHaveBeenCalledWith(copy.copyFailed);
        expect(alerts.successAlert).not.toHaveBeenCalled();
    });

    it("shows the empty text and disables the copy button without deliveries", () => {
        draw([]);

        expect(screen.getByText(copy.empty)).toBeTruthy();
        const button = screen.getByRole("button", {
            name: copy.copy,
        }) as HTMLButtonElement;
        expect(button.disabled).toBe(true);
    });

    it("warns when the list was cut", () => {
        draw([delivery()], true);

        expect(
            screen.getByText(copy.truncated.replace("{count}", "1"))
        ).toBeTruthy();
    });
});
