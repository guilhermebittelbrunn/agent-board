import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardActivityDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BoardActivityItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardActivityItem";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const context = {
    activityCopy: boardsDictionary.activity,
    rolesCopy: boardsDictionary.roles,
    lanesCopy: boardsDictionary.board.columns,
    colorNames: boardsDictionary.board.columnColors.names,
    columnOf: (stageKey: string) =>
        stageKey === "develop" ? "Executando" : null,
};

const activity = (detail: BoardActivityDTO["detail"]): BoardActivityDTO => ({
    id: "a1",
    boardId: "b1",
    actor: { userId: "u1", login: "joao-pm" },
    detail,
    createdAt: "2026-12-02T15:40:00.000Z",
});

const renderItem = (detail: BoardActivityDTO["detail"]) =>
    render(
        <ol>
            <BoardActivityItem activity={activity(detail)} context={context} />
        </ol>
    );

afterEach(cleanup);

describe("BoardActivityItem", () => {
    it("reads a color change on a fixed lane and on a stage, automatic as text", () => {
        renderItem({
            kind: "stage_settings",
            changes: [
                {
                    columnId: "drafts",
                    field: "color",
                    before: null,
                    after: "amber",
                },
                {
                    columnId: "stage:develop",
                    field: "color",
                    before: "blue",
                    after: null,
                },
            ],
        });

        expect(
            screen.getByText("Cor de Rascunhos: automática → Âmbar")
        ).toBeTruthy();
        expect(
            screen.getByText("Cor de Executando: Azul → automática")
        ).toBeTruthy();
    });

    it("reads a WIP limit change with the column name and no limit as text", () => {
        renderItem({
            kind: "stage_settings",
            changes: [
                {
                    stageKey: "develop",
                    field: "wipLimit",
                    before: null,
                    after: 3,
                },
            ],
        });

        expect(
            screen.getByText("joao-pm mudou a configuração das etapas")
        ).toBeTruthy();
        expect(
            screen.getByText("Limite de WIP de Executando: sem limite → 3")
        ).toBeTruthy();
    });

    it("reads an approval gate change", () => {
        renderItem({
            kind: "stage_settings",
            changes: [
                {
                    stageKey: "develop",
                    field: "approvalGate",
                    before: false,
                    after: true,
                },
            ],
        });

        expect(
            screen.getByText(
                "Aprovação antes de Executando: desligado → ligado"
            )
        ).toBeTruthy();
    });

    it("reads a flow override cleared as the board.yml value", () => {
        renderItem({
            kind: "flow_settings",
            changes: [
                { field: "maxStageRetries", before: 2, after: null },
                { field: "autoResolveConflicts", before: null, after: true },
            ],
        });

        expect(
            screen.getByText(
                "Novas tentativas por etapa: 2 → o valor do board.yml"
            )
        ).toBeTruthy();
        expect(
            screen.getByText(
                "Resolver conflitos sozinho: o valor do board.yml → ligado"
            )
        ).toBeTruthy();
    });

    it("reads the discovery switch both ways", () => {
        renderItem({
            kind: "discovery_settings",
            webSearch: { before: true, after: false },
        });

        expect(
            screen.getByText("joao-pm desligou a busca na web das descobertas")
        ).toBeTruthy();
    });

    it("reads a reload with the short sha and the stage lists", () => {
        renderItem({
            kind: "config_reload",
            sha: "abcdef1234567",
            stages: {
                added: [{ key: "qa", column: "QA" }],
                removed: [{ key: "old", column: "Antiga" }],
                changed: [],
                moved: true,
            },
        });

        expect(
            screen.getByText("joao-pm recarregou o board.yml (abcdef1)")
        ).toBeTruthy();
        expect(screen.getByText("Etapas adicionadas: QA")).toBeTruthy();
        expect(screen.getByText("Etapas removidas: Antiga")).toBeTruthy();
        expect(screen.getByText("A ordem das colunas mudou")).toBeTruthy();
    });

    it("reads member invite, role change and both removals", () => {
        const { unmount } = renderItem({
            kind: "member_invite",
            login: "ana",
            role: "operator",
        });
        expect(
            screen.getByText("joao-pm convidou ana como Operador")
        ).toBeTruthy();
        unmount();

        const second = renderItem({
            kind: "member_role",
            login: "ana",
            before: "viewer",
            after: "maintainer",
        });
        expect(
            screen.getByText(
                "joao-pm mudou o papel de ana: Leitor → Mantenedor"
            )
        ).toBeTruthy();
        second.unmount();

        const third = renderItem({
            kind: "member_remove",
            login: "ana",
            role: "viewer",
            status: "pending",
        });
        expect(
            screen.getByText("joao-pm cancelou o convite de ana")
        ).toBeTruthy();
        third.unmount();

        renderItem({
            kind: "member_remove",
            login: "ana",
            role: "viewer",
            status: "active",
        });
        expect(screen.getByText("joao-pm removeu ana (Leitor)")).toBeTruthy();
    });

    it("reads a credential row by column and falls back to the key for a removed stage", () => {
        const { unmount } = renderItem({
            kind: "credential_save",
            stageKey: "develop",
        });
        expect(
            screen.getByText("joao-pm salvou a tarefa agendada de Executando")
        ).toBeTruthy();
        unmount();

        renderItem({ kind: "credential_remove", stageKey: "gone" });
        expect(
            screen.getByText("joao-pm removeu a tarefa agendada de gone")
        ).toBeTruthy();
    });

    it("reads a discarded spec by title", () => {
        renderItem({ kind: "spec_discard", slug: "login", title: "Login" });

        expect(
            screen.getByText('joao-pm descartou a tarefa "Login"')
        ).toBeTruthy();
    });

    it("reads a pause with and without stopped runs, and the resume", () => {
        renderItem({ kind: "dispatch_pause", stoppedRuns: 0 });
        expect(
            screen.getByText("joao-pm pausou os disparos do board")
        ).toBeTruthy();
        cleanup();

        renderItem({ kind: "dispatch_pause", stoppedRuns: 1 });
        expect(
            screen.getByText("joao-pm pausou os disparos e parou 1 execução")
        ).toBeTruthy();
        cleanup();

        renderItem({ kind: "dispatch_pause", stoppedRuns: 2 });
        expect(
            screen.getByText("joao-pm pausou os disparos e parou 2 execuções")
        ).toBeTruthy();
        cleanup();

        renderItem({ kind: "dispatch_resume" });
        expect(
            screen.getByText("joao-pm retomou os disparos do board")
        ).toBeTruthy();
    });

    it.each([
        ["created", "joao-pm configurou o webhook do Discord"],
        ["replaced", "joao-pm trocou o webhook do Discord"],
        ["events", "joao-pm mudou os avisos do webhook do Discord"],
    ] as const)("reads a chat webhook saved as %s", (change, text) => {
        renderItem({ kind: "chat_webhook_save", change });

        expect(screen.getByText(text)).toBeTruthy();
    });

    it("reads the removal of the chat webhook", () => {
        renderItem({ kind: "chat_webhook_remove" });

        expect(
            screen.getByText("joao-pm removeu o webhook do Discord")
        ).toBeTruthy();
    });

    it("reads a detail the contract no longer matches as generic text", () => {
        renderItem(null);

        expect(
            screen.getByText(
                "joao-pm fez uma mudança que esta versão não sabe mostrar"
            )
        ).toBeTruthy();
    });

    it("reads the schedule turning on and off as a headline", () => {
        renderItem({ kind: "cycle_schedule", enabled: true });
        expect(
            screen.getByText("joao-pm ligou a agenda de ciclos")
        ).toBeTruthy();

        cleanup();
        renderItem({ kind: "cycle_schedule", enabled: false });
        expect(
            screen.getByText("joao-pm desligou a agenda de ciclos")
        ).toBeTruthy();
    });
});
