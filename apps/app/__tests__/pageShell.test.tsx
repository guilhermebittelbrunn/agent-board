import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ back: vi.fn() }),
}));

vi.mock("@repo/internationalization/client", () => ({
    getDictionary: () => ({
        dictionary: {
            components: {
                footer: { back: "Voltar", confirm: "Confirmar" },
                spinner: { loading: "Carregando" },
                breadcrumb: { label: "Trilha", more: "Mais" },
            },
        },
        locale: "pt-br",
    }),
}));

vi.mock("@/shared/components/ui/LoadErrorState", () => ({
    LoadErrorState: ({ message }: { message: string }) => (
        <div role="alert">{message}</div>
    ),
}));

const { PageHeader } = await import("@/shared/components/ui/PageHeader");
const { Container } = await import("@/shared/components/ui/Container");
const { PageSkeleton } = await import("@/shared/components/ui/PageSkeleton");
const { Header } = await import("@/shared/components/ui/Header");

const HEIGHT_CLASS = /(?:^|\s)(h-\d+)(?:\s|$)/;

afterEach(cleanup);

describe("PageHeader", () => {
    it("renderiza um único h1 com o título", () => {
        render(<PageHeader title="Entidades" />);

        const headings = screen.getAllByRole("heading", { level: 1 });
        expect(headings).toHaveLength(1);
        expect(headings[0]?.textContent).toBe("Entidades");
    });

    it("mostra descrição e ações só quando são passadas", () => {
        const { container, rerender } = render(<PageHeader title="Equipe" />);
        expect(container.querySelector("p")).toBeNull();
        expect(screen.queryByRole("button")).toBeNull();

        rerender(
            <PageHeader
                actions={<button type="button">Adicionar</button>}
                description="Quem tem acesso"
                title="Equipe"
            />
        );

        expect(screen.getByText("Quem tem acesso")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Adicionar" })).toBeTruthy();
    });
});

describe("Container com cabeçalho de página", () => {
    const header = <PageHeader title="Minha conta" />;

    it("mantém o cabeçalho visível durante a carga", () => {
        render(
            <Container header={header} loading>
                <p>conteúdo</p>
            </Container>
        );

        expect(
            screen.getByRole("heading", { level: 1, name: "Minha conta" })
        ).toBeTruthy();
        expect(screen.queryByText("conteúdo")).toBeNull();
    });

    it("mantém o cabeçalho visível com erro de carga", () => {
        render(
            <Container header={header} loadError="Falhou">
                <p>conteúdo</p>
            </Container>
        );

        expect(
            screen.getByRole("heading", { level: 1, name: "Minha conta" })
        ).toBeTruthy();
        expect(screen.getByRole("alert").textContent).toBe("Falhou");
    });

    it("limita a largura só com width narrow", () => {
        const { container, rerender } = render(
            <Container header={header}>conteúdo</Container>
        );
        expect(container.firstElementChild?.className).not.toContain(
            "max-w-4xl"
        );

        rerender(
            <Container header={header} width="narrow">
                conteúdo
            </Container>
        );

        const narrow = container.querySelector(".max-w-4xl");
        expect(narrow?.textContent).toBe("conteúdo");
        expect(
            container.firstElementChild?.className.includes("max-w-4xl")
        ).toBe(false);
    });

    it("deixa o cabeçalho fora da largura estreita", () => {
        const { container } = render(
            <Container header={header} width="narrow">
                conteúdo
            </Container>
        );

        const heading = screen.getByRole("heading", { level: 1 });
        expect(heading.closest(".max-w-4xl")).toBeNull();
        expect(container.querySelector(".max-w-4xl")).not.toBeNull();
    });
});

describe("PageSkeleton", () => {
    const bodyOf = (container: HTMLElement) =>
        container.children.item(1) as HTMLElement | null;

    it("reserva a barra do breadcrumb com a mesma altura do Header", () => {
        const heightOf = (element: Element | null) =>
            element?.className.match(HEIGHT_CLASS)?.[1];

        const { container: skeleton } = render(<PageSkeleton />);
        const skeletonHeight = heightOf(skeleton.firstElementChild);
        cleanup();
        const { container: page } = render(<Header page="Conta" />);

        expect(skeletonHeight).toBeDefined();
        expect(skeletonHeight).toBe(heightOf(page.firstElementChild));
    });

    it("usa a mesma classe de corpo e de largura que o Container", () => {
        const { container: skeleton } = render(<PageSkeleton width="narrow" />);
        const skeletonBody = bodyOf(skeleton)?.className;
        cleanup();
        const { container: page } = render(
            <Container header={<PageHeader title="Conta" />} width="narrow">
                conteúdo
            </Container>
        );

        expect(skeletonBody).toBe(page.firstElementChild?.className);
    });

    it("limita só o corpo da carga com width narrow, como o Container", () => {
        const { container } = render(
            <PageSkeleton width="narrow">
                <p>tabela</p>
            </PageSkeleton>
        );

        const narrow = container.querySelector(".max-w-4xl");
        expect(narrow?.textContent).toBe("tabela");
        expect(narrow?.querySelector('[data-slot="skeleton"]')).toBeNull();
    });

    it("só reserva descrição e ações quando a tela tem", () => {
        const countSkeletons = (element: HTMLElement | null) =>
            element?.querySelectorAll('[data-slot="skeleton"]').length ?? 0;

        const { container, rerender } = render(<PageSkeleton />);
        const bare = countSkeletons(bodyOf(container));

        rerender(<PageSkeleton actions description />);

        expect(countSkeletons(bodyOf(container))).toBe(bare + 2);
    });

    it("renderiza o corpo da carga abaixo do título", () => {
        render(
            <PageSkeleton>
                <p>tabela</p>
            </PageSkeleton>
        );

        expect(screen.getByText("tabela")).toBeTruthy();
    });
});

describe("Página que termina no fim da janela", () => {
    it("publica o atributo que o layout do painel observa", () => {
        const { container } = render(<Container fill>quadro</Container>);
        const layout = readFileSync(
            join(
                process.cwd(),
                "app/[locale]/(authenticated)/(common)/layout.tsx"
            ),
            "utf8"
        );

        expect(container.querySelector("[data-fill-viewport]")).not.toBeNull();
        expect(layout).toContain("has-[[data-fill-viewport]]:h-dvh");
        expect(layout).toContain("has-[[data-fill-viewport]]:min-h-0");
    });

    it("não publica o atributo nas demais páginas", () => {
        const { container } = render(<Container>lista</Container>);

        expect(container.querySelector("[data-fill-viewport]")).toBeNull();
    });

    it("o esqueleto sem título desenha só a linha de ações", () => {
        const { container } = render(<PageSkeleton title={false} />);

        expect(
            container.querySelectorAll('[data-slot="skeleton"]')
        ).toHaveLength(2);
    });
});
