import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type { CardArtifactContentDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArtifactPreviewDialog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ArtifactPreviewDialog";
import { artifactAt } from "./cardEventFixtures";

const { artifactMock, eventsMock } = vi.hoisted(() => ({
    artifactMock: vi.fn(),
    eventsMock: vi.fn(),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardArtifact",
    () => ({
        useFindCardArtifact: (...args: unknown[]) => artifactMock(...args),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListCardEvents",
    () => ({ useListCardEvents: () => eventsMock() })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const config = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [{ key: "analyze", column: "Análise", command: "/analyze" }],
}).data;
if (!config) {
    throw new Error("invalid config");
}

const SHA = "3f2a9c1e7b4d5a6f8e9c0b1a2d3e4f5a6b7c8d9e";
const NEW_SHA = "9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d";
const SHORT_SHA = 7;
const LATER_MINUTE = 5;
const ROWS = 250;
const CAP = 200;

const content = (
    overrides: Partial<CardArtifactContentDTO>
): CardArtifactContentDTO => ({
    eventId: "p1",
    path: "docs/plan.md",
    commitSha: SHA,
    attachedAt: "2026-11-26T10:00:00.000Z",
    kind: "markdown",
    size: 10,
    content: "# Plano\n\n<script>alert(1)</script>",
    ...overrides,
});

const UNPROCESSABLE = 422;
const apiError = (code: string) => {
    const axiosHeaders = new AxiosHeaders();
    const requestConfig = { headers: axiosHeaders };
    return new AxiosError(
        "Request failed",
        "ERR_BAD_REQUEST",
        requestConfig,
        {},
        {
            status: UNPROCESSABLE,
            statusText: "Unprocessable",
            headers: new AxiosHeaders(),
            config: requestConfig,
            data: { error: { code } },
        } as never
    );
};

const noop = vi.fn();
const draw = (
    handlers: Partial<{
        onBack: () => void;
        onOpenRepoFile: (path: string) => void;
        onReplace: (target: { eventId: string; path: string | null }) => void;
    }> = {}
) =>
    render(
        <ArtifactPreviewDialog
            board={{
                id: "b1",
                repository: { owner: "octo", name: "app" } as never,
                config,
            }}
            boardsDictionary={boardsDictionary}
            canGoBack={Boolean(handlers.onBack)}
            card={{ slug: "x" }}
            onBack={handlers.onBack ?? noop}
            onClose={noop}
            onOpenRepoFile={handlers.onOpenRepoFile ?? noop}
            onReplace={handlers.onReplace ?? noop}
            target={{ eventId: "p1", path: null }}
        />
    );

beforeEach(() => {
    eventsMock.mockReturnValue({
        data: [artifactAt("p1", 0, "docs/plan.md", SHA)],
    });
    artifactMock.mockReturnValue({
        data: content({}),
        isLoading: false,
        error: null,
    });
});

afterEach(cleanup);

describe("ArtifactPreviewDialog", () => {
    it("renders markdown with raw HTML as text and links to the commit on GitHub", () => {
        draw();
        const dialog = screen.getByRole("dialog");

        expect(within(dialog).getByText("Plano")).toBeTruthy();
        expect(dialog.querySelector("script")).toBeNull();
        expect(dialog.textContent).toContain("<script>alert(1)</script>");
        expect(
            within(dialog)
                .getByRole("link", { name: "Abrir no GitHub" })
                .getAttribute("href")
        ).toBe(`https://github.com/octo/app/blob/${SHA}/docs/plan.md`);
        expect(dialog.textContent).toContain(SHA.slice(0, SHORT_SHA));
    });

    it("shows text in a monospaced block", () => {
        artifactMock.mockReturnValue({
            data: content({ kind: "text", path: "a.json", content: '{"a":1}' }),
            isLoading: false,
            error: null,
        });
        draw();

        expect(
            screen.getByRole("dialog").querySelector("pre")?.textContent
        ).toBe('{"a":1}');
    });

    it("shows an html file in a sandboxed frame without script permissions", () => {
        const page = "<h1>Home</h1><script>document.title='x'</script>";
        artifactMock.mockReturnValue({
            data: content({ kind: "html", path: "home.html", content: page }),
            isLoading: false,
            error: null,
        });
        draw();
        const dialog = screen.getByRole("dialog");
        const frame = dialog.querySelector("iframe");

        expect(frame?.getAttribute("sandbox")).toBe("");
        expect(frame?.getAttribute("srcdoc")).toBe(page);
        expect(dialog.querySelector("script")).toBeNull();
    });

    it("shows a CSV as a table cut at 200 rows with the note", () => {
        const body = Array.from({ length: ROWS }, (_, i) => `${i},x`).join(
            "\n"
        );
        artifactMock.mockReturnValue({
            data: content({
                kind: "csv",
                path: "r.csv",
                content: `n,v\n${body}`,
            }),
            isLoading: false,
            error: null,
        });
        draw();
        const dialog = screen.getByRole("dialog");

        expect(dialog.querySelectorAll("tbody tr")).toHaveLength(CAP);
        expect(
            within(dialog).getByText("Mostrando 200 de 250 linhas.")
        ).toBeTruthy();
    });

    it("shows the empty state for an empty file", () => {
        artifactMock.mockReturnValue({
            data: content({ content: "" }),
            isLoading: false,
            error: null,
        });
        draw();

        expect(screen.getByText("Arquivo vazio")).toBeTruthy();
    });

    it("shows the translated error and keeps the GitHub link", () => {
        artifactMock.mockReturnValue({
            data: undefined,
            isLoading: false,
            error: apiError("ARTIFACT_TOO_LARGE"),
        });
        draw();
        const dialog = screen.getByRole("dialog");

        expect(dialog.textContent).toContain("O arquivo passa de 1 MB");
        expect(
            within(dialog).getByRole("link", { name: "Abrir no GitHub" })
        ).toBeTruthy();
    });

    it("hands a relative link to the opener and offers Back", () => {
        const opened: string[] = [];
        const onBack = vi.fn();
        artifactMock.mockReturnValue({
            data: content({ content: "[notes](notes.md)" }),
            isLoading: false,
            error: null,
        });
        draw({ onBack, onOpenRepoFile: (path) => opened.push(path) });

        fireEvent.click(screen.getByRole("link", { name: "notes" }));
        fireEvent.click(screen.getByRole("button", { name: "Voltar" }));

        expect(opened).toEqual(["docs/notes.md"]);
        expect(onBack).toHaveBeenCalled();
    });

    it("warns about a newer version and switches to it", () => {
        const onReplace = vi.fn();
        eventsMock.mockReturnValue({
            data: [
                artifactAt("p1", 0, "docs/plan.md", SHA),
                artifactAt("p2", LATER_MINUTE, "docs/plan.md", NEW_SHA),
            ],
        });
        draw({ onReplace });

        expect(
            screen.getByText("Há uma versão mais nova deste arquivo")
        ).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", { name: "Ver a mais nova" })
        );

        expect(onReplace).toHaveBeenCalledWith({ eventId: "p2", path: null });
    });

    it("does not warn on the latest version", () => {
        draw();

        expect(
            screen.queryByText("Há uma versão mais nova deste arquivo")
        ).toBeNull();
    });

    it("copies the card address with the artifact parameter", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.assign(navigator, { clipboard: { writeText } });
        draw();

        fireEvent.click(screen.getByRole("button", { name: "Copiar link" }));

        expect(await screen.findByText("Copiado")).toBeTruthy();
        expect(writeText.mock.calls.at(0)?.at(0)).toContain("artifact=p1");
    });
});
