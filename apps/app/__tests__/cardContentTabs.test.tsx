import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardContentTabs } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardContentTabs";

const { search } = vi.hoisted(() => ({ search: { value: "" } }));

vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(search.value),
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListCardEvents",
    () => ({ useListCardEvents: () => ({ data: [] }) })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts",
    () => ({ CardArtifacts: () => <div>artifacts-body</div> })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardRuns",
    () => ({
        CardRuns: ({ openRunId }: { openRunId: string }) => (
            <div>runs-body:{openRunId}</div>
        ),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RequestPanel",
    () => ({ RequestPanel: () => <div>request-body</div> })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const tabs = boardsDictionary.cardDetail.tabs;

const board = {
    id: "b",
    config: {},
    repository: { owner: "o", name: "n" },
} as unknown as BoardViewDTO;

const draw = (request: CardDTO["request"]) =>
    render(
        <CardContentTabs
            board={board}
            boardsDictionary={boardsDictionary}
            card={{ slug: "alpha", request } as CardDTO}
            task={<div>task-body</div>}
        />
    );

afterEach(() => {
    cleanup();
    search.value = "";
    window.history.replaceState(null, "", "/");
});

describe("CardContentTabs", () => {
    it("shows Task and Artifacts for a card without a request", () => {
        draw(null);

        const names = screen.getAllByRole("tab").map((tab) => tab.textContent);
        expect(names).toEqual([tabs.spec, tabs.artifacts, tabs.runs]);
        expect(screen.getByText("task-body")).not.toBeNull();
    });

    it("adds the Request tab between them when the card has a request", () => {
        draw({
            text: "pedido",
            attachments: [],
        } as unknown as CardDTO["request"]);

        const names = screen.getAllByRole("tab").map((tab) => tab.textContent);
        expect(names).toEqual([
            tabs.spec,
            tabs.request,
            tabs.artifacts,
            tabs.runs,
        ]);
    });
});

describe("CardContentTabs linked to a run", () => {
    it("opens the Runs tab on that run, and drops it from the address on a tab change", () => {
        search.value = "run=r7";
        window.history.replaceState(null, "", "/cards/alpha?run=r7&path=a");
        draw(null);

        expect(screen.getByText("runs-body:r7")).not.toBeNull();
        fireEvent.mouseDown(screen.getByRole("tab", { name: tabs.spec }), {
            button: 0,
        });

        expect(window.location.search).toBe("?path=a");
    });
});
