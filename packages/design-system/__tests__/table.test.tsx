import { Table } from "@repo/design-system/components/ui/table";
import { getDictionary } from "@repo/internationalization/client";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

const tableCopy = getDictionary().dictionary.components.table;

type Row = Record<string, unknown> & { slug: string; name: string };

const COLUMNS = [
    { dataIndex: "name", title: "Nome" },
    { dataIndex: "slug", title: "Slug" },
];

const LOADING_ROWS = 3;

afterEach(cleanup);

function bodyRows(container: HTMLElement) {
    return Array.from(container.querySelectorAll("tbody tr"));
}

describe("Table", () => {
    it("desenha três linhas de esqueleto, uma célula por coluna, enquanto carrega sem dados", () => {
        const { container } = render(
            <Table<Row> columns={COLUMNS} dataSource={[]} loading />
        );

        const rows = bodyRows(container);
        expect(rows).toHaveLength(LOADING_ROWS);
        for (const row of rows) {
            expect(row.querySelectorAll("td")).toHaveLength(COLUMNS.length);
            expect(row.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(
                COLUMNS.length
            );
        }
        expect(
            container.querySelector("table")?.getAttribute("aria-busy")
        ).toBe("true");
        expect(screen.queryByText(tableCopy.empty)).toBeNull();
    });

    it("mantém as linhas carregadas, sem esqueleto, quando recarrega uma lista com dados", () => {
        const { container } = render(
            <Table<Row>
                columns={COLUMNS}
                dataSource={[{ slug: "acme", name: "Acme" }]}
                loading
                rowKey="slug"
            />
        );

        expect(bodyRows(container)).toHaveLength(1);
        expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
        expect(screen.getByText("Acme")).toBeTruthy();
    });

    it("mostra o texto de vazio padrão do dicionário quando o chamador não passa um", () => {
        const { container } = render(
            <Table<Row> columns={COLUMNS} dataSource={[]} />
        );

        const cell = screen.getByText(tableCopy.empty);
        expect(cell.tagName).toBe("TD");
        expect(cell.getAttribute("colspan")).toBe(String(COLUMNS.length));
        expect(
            container.querySelector("table")?.hasAttribute("aria-busy")
        ).toBe(false);
    });

    it("usa o texto de vazio do chamador no lugar do padrão", () => {
        render(
            <Table<Row>
                columns={COLUMNS}
                dataSource={[]}
                locale={{ emptyText: "Nenhum membro ainda." }}
            />
        );

        expect(screen.getByText("Nenhum membro ainda.")).toBeTruthy();
        expect(screen.queryByText(tableCopy.empty)).toBeNull();
    });

    it("aceita rowKey em função e mantém cada linha ligada ao seu registro quando a ordem muda", () => {
        const first: Row[] = [
            { slug: "acme", name: "Acme" },
            { slug: "globex", name: "Globex" },
        ];
        const { container, rerender } = render(
            <Table<Row>
                columns={[
                    {
                        dataIndex: "name",
                        title: "Nome",
                        render: (value: string) => (
                            <input defaultValue={value} />
                        ),
                    },
                ]}
                dataSource={first}
                rowKey={(record) => `row-${record.slug}`}
            />
        );

        const acmeInput = container.querySelector("input");
        expect(acmeInput?.value).toBe("Acme");

        rerender(
            <Table<Row>
                columns={[
                    {
                        dataIndex: "name",
                        title: "Nome",
                        render: (value: string) => (
                            <input defaultValue={value} />
                        ),
                    },
                ]}
                dataSource={[...first].reverse()}
                rowKey={(record) => `row-${record.slug}`}
            />
        );

        const inputs = container.querySelectorAll("input");
        expect(inputs[1]).toBe(acmeInput);
        expect(inputs[1]?.value).toBe("Acme");
    });

    it("renderiza a célula com o render da coluna, recebendo valor, registro e índice", () => {
        render(
            <Table<Row>
                columns={[
                    {
                        dataIndex: "name",
                        title: "Nome",
                        render: (value: string, record: Row, index: number) =>
                            `${index}:${value}:${record.slug}`,
                    },
                ]}
                dataSource={[{ slug: "acme", name: "Acme" }]}
                rowKey="slug"
            />
        );

        expect(screen.getByText("0:Acme:acme")).toBeTruthy();
    });

    it("com stackOnMobile, rotula com o título da coluna cada célula a partir da segunda", () => {
        const { container } = render(
            <Table<Row>
                columns={COLUMNS}
                dataSource={[{ slug: "acme", name: "Acme" }]}
                rowKey="slug"
                stackOnMobile
            />
        );

        const cells = container.querySelectorAll("tbody td");
        expect(cells[0]?.querySelector("span.md\\:hidden")).toBeNull();
        expect(cells[1]?.querySelector("span.md\\:hidden")?.textContent).toBe(
            "Slug"
        );
    });

    it("sem stackOnMobile, nenhuma célula traz rótulo de coluna", () => {
        const { container } = render(
            <Table<Row>
                columns={COLUMNS}
                dataSource={[{ slug: "acme", name: "Acme" }]}
                rowKey="slug"
            />
        );

        expect(container.querySelector("tbody span.md\\:hidden")).toBeNull();
    });
});
