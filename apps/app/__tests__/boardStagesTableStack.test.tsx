import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BoardStagesTable } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardStagesTable";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const config = {
    stages: [
        {
            key: "analyze",
            column: "Análise",
            command: "/analyze",
            agent: "planejador-tarefa",
            runners: ["local"],
            approval: "optional",
            effort: "high",
            model: "opus",
        },
        {
            key: "develop",
            column: "Executando",
            command: "/develop",
            runners: ["local", "cloud"],
            approval: "none",
            onRework: undefined,
        },
    ],
} as unknown as Parameters<typeof BoardStagesTable>[0]["config"];

describe("BoardStagesTable", () => {
    afterEach(cleanup);

    it("repete o título de cada coluna depois da primeira em cada linha, para empilhar no celular", () => {
        const { container } = render(
            <BoardStagesTable
                boardsDictionary={boardsDictionary}
                config={config}
            />
        );

        const rows = container.querySelectorAll("tbody tr");
        expect(rows).toHaveLength(2);
        const labels = [...rows[0].querySelectorAll("span.md\\:hidden")].map(
            (label) => label.textContent
        );
        expect(labels).toContain(
            boardsDictionary.settings.table.commandAndAgent
        );
        expect(labels).not.toContain(boardsDictionary.settings.table.column);
    });

    it("esconde o cabeçalho abaixo de md", () => {
        const { container } = render(
            <BoardStagesTable
                boardsDictionary={boardsDictionary}
                config={config}
            />
        );

        expect(container.querySelector("thead")?.className).toContain(
            "max-md:hidden"
        );
    });

    it("mostra a verificação só na etapa que tem uma", () => {
        const [first, second] = config.stages;
        const { container } = render(
            <BoardStagesTable
                boardsDictionary={boardsDictionary}
                config={{
                    ...config,
                    stages: [
                        first,
                        {
                            ...second,
                            verify: {
                                command: "pnpm test",
                                timeoutMinutes: 10,
                            },
                        },
                    ],
                }}
            />
        );

        const rows = container.querySelectorAll("tbody tr");
        expect(rows[0].textContent).not.toContain("Verificação:");
        expect(rows[1].textContent).toContain(
            "Verificação: pnpm test (até 10 min)"
        );
    });
});
