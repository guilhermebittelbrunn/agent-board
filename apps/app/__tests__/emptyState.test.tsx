import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EmptyState } from "@/shared/components/ui/EmptyState";

afterEach(cleanup);

describe("EmptyState", () => {
    it("sem título, é só a nota com a descrição", () => {
        const { container } = render(
            <EmptyState description="Nenhum runner registrado." />
        );

        expect(container.childElementCount).toBe(1);
        expect(container.firstElementChild?.tagName).toBe("P");
        expect(container.textContent).toBe("Nenhum runner registrado.");
    });

    it("com título e ação, mostra os três", () => {
        render(
            <EmptyState
                action={<button type="button">Novo ciclo</button>}
                description="Use Novo ciclo para escolher as specs."
                title="Nenhum ciclo ainda"
            />
        );

        expect(screen.getByText("Nenhum ciclo ainda")).toBeTruthy();
        expect(
            screen.getByText("Use Novo ciclo para escolher as specs.")
        ).toBeTruthy();
        expect(screen.getByRole("button", { name: "Novo ciclo" })).toBeTruthy();
    });

    it("com ação e sem título, mostra a descrição e a ação", () => {
        const { container } = render(
            <EmptyState
                action={<button type="button">Gerar código</button>}
                description="Nenhum runner registrado."
            />
        );

        expect(container.firstElementChild?.tagName).toBe("DIV");
        expect(container.querySelectorAll("p")).toHaveLength(1);
        expect(screen.getByText("Nenhum runner registrado.")).toBeTruthy();
        expect(
            screen.getByRole("button", { name: "Gerar código" })
        ).toBeTruthy();
    });
});
