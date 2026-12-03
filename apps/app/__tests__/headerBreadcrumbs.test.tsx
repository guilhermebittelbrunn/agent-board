import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Header } from "@/shared/components/ui/Header";

afterEach(cleanup);

const breadcrumbs = [
    { label: "Meus boards", href: "/pt-br/boards" },
    { label: "sample-app", href: "/pt-br/boards/b1" },
];

describe("Header no celular", () => {
    it("mostra o pai imediato como link de voltar, só abaixo de md", () => {
        render(<Header breadcrumbs={breadcrumbs} page="Login" />);

        const back = screen.getByRole("link", {
            name: "Voltar para sample-app",
        });
        expect(back.getAttribute("href")).toBe("/pt-br/boards/b1");
        expect(back.closest("li")?.className).toContain("md:hidden");
        expect(back.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
            "true"
        );
    });

    it("esconde ancestrais e a página atual abaixo de md", () => {
        render(<Header breadcrumbs={breadcrumbs} page="Login" />);

        const ancestor = screen.getByRole("link", { name: "Meus boards" });
        expect(ancestor.closest("li")?.className).toContain("hidden");
        expect(ancestor.closest("li")?.className).toContain("md:inline-flex");

        const current = screen.getByText("Login");
        expect(current.closest("li")?.className).toContain("hidden");
        expect(current.closest("li")?.className).toContain("md:inline-flex");
    });

    it("sem trilha, mostra o título e nenhum link de voltar", () => {
        render(<Header page="Meus boards" />);

        expect(screen.queryByRole("link")).toBeNull();
        const current = screen.getByText("Meus boards");
        expect(current.closest("li")?.className).not.toContain("hidden");
    });
});
