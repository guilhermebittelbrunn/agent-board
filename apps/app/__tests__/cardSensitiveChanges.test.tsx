import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    branchChangesVersion,
    readsBranchChangesOnLoad,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/branchChangesOf";
import { CardSensitiveChanges } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardSensitiveChanges";

const { hookMock } = vi.hoisted(() => ({ hookMock: vi.fn() }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardBranchChanges",
    () => ({
        useFindCardBranchChanges: (...args: unknown[]) => hookMock(...args),
    })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.cardDetail.sensitiveChanges;

const card = (extra: Record<string, unknown> = {}) =>
    ({
        slug: "x",
        branch: "feat/x",
        lane: "stage",
        pullRequest: null,
        activeRunId: null,
        ...extra,
    }) as unknown as CardDTO;

const file = (path: string, sensitive: boolean) => ({
    path,
    previousPath: null,
    status: "modified",
    url: `https://github.com/o/r/compare/main...feat/x#${path}`,
    sensitive,
});

const ready = (files: unknown[], truncated = false) => ({
    status: "ready",
    base: "main",
    truncated,
    files,
});

const show = (data: unknown, extra: Record<string, unknown> = {}) => {
    hookMock.mockReturnValue({ data });
    return render(
        <CardSensitiveChanges
            boardId="b1"
            boardsDictionary={boardsDictionary}
            card={card(extra)}
        />
    );
};

beforeEach(() => hookMock.mockReset());
afterEach(cleanup);

describe("CardSensitiveChanges", () => {
    it("lists only the sensitive files and names the base", () => {
        show(
            ready([
                file(".github/workflows/ci.yml", true),
                file("src/a.ts", false),
            ])
        );

        expect(screen.getByRole("region", { name: copy.label })).toBeTruthy();
        expect(screen.getByText(copy.title)).toBeTruthy();
        expect(screen.getByText(".github/workflows/ci.yml")).toBeTruthy();
        expect(screen.queryByText("src/a.ts")).toBeNull();
        expect(
            screen.getByText(copy.note.replace("{base}", "main"))
        ).toBeTruthy();
    });

    it("says the list is incomplete even with nothing found", () => {
        show(ready([file("src/a.ts", false)], true));

        expect(screen.getByText(copy.incompleteTitle)).toBeTruthy();
        expect(screen.getByText(copy.incomplete)).toBeTruthy();
        expect(screen.queryByRole("list")).toBeNull();
    });

    it("ignores a cached answer once the pull request is merged", () => {
        const view = show(ready([file(".mcp.json", true)]), {
            pullRequest: { state: "merged", headSha: "abc" },
        });

        expect(view.container.textContent).toBe("");
    });

    it.each([
        ["reading or failed", undefined],
        ["nothing sensitive", ready([file("src/a.ts", false)])],
        ["branch not on GitHub", { status: "missing", base: "main" }],
    ])("draws nothing when %s", (_name, data) => {
        expect(show(data).container.textContent).toBe("");
    });
});

describe("when the card reads the branch changes", () => {
    const open = { state: "open", headSha: "abc" };

    it.each([
        ["a card in a stage", {}, true],
        ["an open pull request", { pullRequest: open }, true],
        ["tasks", { lane: "tasks" }, false],
        ["no branch", { branch: null }, false],
        ["merged", { pullRequest: { ...open, state: "merged" } }, false],
        ["closed", { pullRequest: { ...open, state: "closed" } }, false],
    ])("%s", (_name, extra, expected) => {
        expect(readsBranchChangesOnLoad(card(extra))).toBe(expected);
    });

    it("versions the read by the head, then by the active run", () => {
        expect(
            branchChangesVersion(card({ pullRequest: open, activeRunId: "r1" }))
        ).toBe("abc");
        expect(branchChangesVersion(card({ activeRunId: "r1" }))).toBe("r1");
        expect(branchChangesVersion(card())).toBeNull();
    });
});
