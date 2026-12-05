import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardFlowSettings } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard } from "./runCardFixtures";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

const { BoardFlowSettingsForm } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardFlowSettingsForm"
);
const { buildFlowSettingsSchema, toFlowSettingsRequest } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/flowSettingsSchema"
);

const dictionary = globalTranslations["pt-br"];
const boardsDictionary = dictionary.apps.app.pages.common.boards;

const FROM_YML: BoardFlowSettings = {
    maxStageRetries: { value: 2, source: "yml", yml: 2 },
    autoResolveConflicts: { value: true, source: "yml", yml: true },
};

const board = (flowSettings: BoardFlowSettings = FROM_YML): BoardViewDTO =>
    ({
        ...runBoard(),
        id: "b1",
        flowSettings,
    }) as BoardViewDTO;

function draw(
    flowSettings: BoardFlowSettings = FROM_YML,
    { canEdit = true }: { canEdit?: boolean } = {}
) {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
        <BoardFlowSettingsForm
            board={board(flowSettings)}
            boardsDictionary={boardsDictionary}
            canEdit={canEdit}
            isSaving={false}
            onSave={onSave}
        />
    );
    return { onSave };
}

const RESTORE_YML_BUTTON = /ao valor do board\.yml/;
const OWNER_ONLY_NOTE = /Só o dono do board muda o fluxo\./;

const retriesInput = () =>
    screen.getByLabelText("Novas tentativas por etapa") as HTMLInputElement;

beforeEach(() => {
    // The switch primitive measures itself; jsdom has no ResizeObserver.
    globalThis.ResizeObserver ??= class {
        observe() {
            return;
        }
        unobserve() {
            return;
        }
        disconnect() {
            return;
        }
    };
});
afterEach(cleanup);

describe("flowSettingsSchema", () => {
    const schema = buildFlowSettingsSchema(dictionary);

    it("takes a whole number from 0 to 3", () => {
        for (const value of ["0", "3"]) {
            expect(
                schema.safeParse({
                    maxStageRetries: value,
                    autoResolveConflicts: true,
                }).success
            ).toBe(true);
        }
    });

    it("refuses 4, a fraction and an empty field, with the copy from the dictionary", () => {
        for (const value of ["4", "1.5", ""]) {
            const result = schema.safeParse({
                maxStageRetries: value,
                autoResolveConflicts: true,
            });
            expect(result.success).toBe(false);
            expect(result.error?.issues[0]?.message).toBe(
                "Use um número inteiro de 0 a 3."
            );
        }
    });

    it("sends only what changed", () => {
        const values = { maxStageRetries: "1", autoResolveConflicts: false };
        expect(
            toFlowSettingsRequest(values, { maxStageRetries: true })
        ).toEqual({ maxStageRetries: 1 });
        expect(toFlowSettingsRequest(values, {})).toEqual({});
    });
});

describe("BoardFlowSettingsForm", () => {
    it("shows the board.yml origin and the read-only limits", () => {
        draw();

        expect(screen.getAllByText("Valor do board.yml")).toHaveLength(2);
        expect(retriesInput().value).toBe("2");
        expect(screen.getByText("Outros limites do board.yml")).toBeTruthy();
        expect(screen.getByRole("note")).toBeTruthy();
    });

    it("saves only the retries the owner changed", async () => {
        const { onSave } = draw();

        fireEvent.change(retriesInput(), { target: { value: "0" } });
        fireEvent.click(screen.getByRole("button", { name: "Salvar fluxo" }));

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith({ maxStageRetries: 0 })
        );
    });

    it("puts a board value back to the board.yml one", async () => {
        const { onSave } = draw({
            ...FROM_YML,
            autoResolveConflicts: { value: false, source: "board", yml: true },
        });

        expect(
            screen.getByText("Definido neste board · no board.yml: ligado")
        ).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", {
                name: "Voltar Resolver conflitos com a base sozinho ao valor do board.yml",
            })
        );

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith({
                autoResolveConflicts: null,
            })
        );
    });

    it("leaves everything disabled and without actions for someone who is not the owner", () => {
        draw(
            {
                ...FROM_YML,
                maxStageRetries: { value: 0, source: "board", yml: 2 },
            },
            { canEdit: false }
        );

        expect(retriesInput().disabled).toBe(true);
        expect(screen.getByRole("switch").hasAttribute("disabled")).toBe(true);
        expect(
            screen.queryByRole("button", { name: "Salvar fluxo" })
        ).toBeNull();
        expect(
            screen.queryByRole("button", { name: RESTORE_YML_BUTTON })
        ).toBeNull();
        expect(screen.getByText(OWNER_ONLY_NOTE)).toBeTruthy();
    });
});

describe("BoardRulesSummary", () => {
    it("shows the retries in effect, with the board override over board.yml", async () => {
        const { BoardRulesSummary } = await import(
            "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardRulesSummary"
        );
        render(
            <BoardRulesSummary
                boardsDictionary={boardsDictionary}
                config={runBoard().config}
                flowSettings={{
                    ...FROM_YML,
                    maxStageRetries: { value: 0, source: "board", yml: 2 },
                }}
            />
        );

        expect(screen.getByText("até 0 por etapa que falhar")).toBeTruthy();
    });

    it("shows the sandbox off, and on with the count of extra domains", async () => {
        const { BoardRulesSummary } = await import(
            "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardRulesSummary"
        );
        const config = runBoard().config;
        const drawRules = (allowedDomains: string[], enabled = true) =>
            render(
                <BoardRulesSummary
                    boardsDictionary={boardsDictionary}
                    config={{ ...config, sandbox: { enabled, allowedDomains } }}
                />
            );

        drawRules([], false);
        expect(screen.getByText("Sandbox das sessões")).toBeTruthy();
        expect(screen.getByText("Desligado")).toBeTruthy();
        cleanup();
        drawRules(["pypi.org"]);
        expect(screen.getByText("Ligado · 1 domínio extra")).toBeTruthy();
        cleanup();
        drawRules(["pypi.org", "*.pythonhosted.org"]);
        expect(screen.getByText("Ligado · 2 domínios extras")).toBeTruthy();
        cleanup();
        drawRules([]);
        expect(screen.getByText("Ligado")).toBeTruthy();
    });
});

describe("BoardSandboxSummary", () => {
    it("lists the extra domains of a board with the sandbox on", async () => {
        const { BoardSandboxSummary } = await import(
            "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSandboxSummary"
        );
        render(
            <BoardSandboxSummary
                boardsDictionary={boardsDictionary}
                sandbox={{
                    enabled: true,
                    allowedDomains: ["pypi.org", "*.pythonhosted.org"],
                }}
            />
        );

        expect(screen.getByText("Ligado")).toBeTruthy();
        expect(
            screen
                .getByText("pypi.org, *.pythonhosted.org")
                .getAttribute("translate")
        ).toBe("no");
    });

    it("shows a dash when the sandbox is off and the board adds no domain", async () => {
        const { BoardSandboxSummary } = await import(
            "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSandboxSummary"
        );
        render(
            <BoardSandboxSummary
                boardsDictionary={boardsDictionary}
                sandbox={{ enabled: false, allowedDomains: [] }}
            />
        );

        expect(screen.getByText("Desligado")).toBeTruthy();
        expect(screen.getByText("—")).toBeTruthy();
    });
});
