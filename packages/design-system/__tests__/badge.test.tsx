import { Badge } from "@repo/design-system/components/ui/badge";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

function dotOf(badge: HTMLElement) {
    return badge.querySelector('span[aria-hidden="true"]');
}

describe("Badge", () => {
    it("não desenha ponto por padrão", () => {
        render(<Badge variant="success">Concluído</Badge>);

        expect(dotOf(screen.getByText("Concluído"))).toBeNull();
    });

    it("desenha o ponto no tom da variante, fora da árvore de acessibilidade", () => {
        render(
            <Badge dot variant="warning">
                Esperando você
            </Badge>
        );

        const badge = screen.getByText("Esperando você");
        const dot = dotOf(badge);
        expect(dot).toBeTruthy();
        expect(dot?.className).toContain("bg-warning");
        expect(dot?.className).not.toContain("animate-pulse");
        expect(badge.textContent).toBe("Esperando você");
    });

    it("pulsa o ponto só quando o movimento é permitido", () => {
        render(
            <Badge dot pulse variant="info">
                Rodando
            </Badge>
        );

        const dot = dotOf(screen.getByText("Rodando"));
        expect(dot?.className).toContain("motion-safe:animate-pulse");
        expect(dot?.className).toContain("bg-signal");
    });

    it("ignora pulse sem dot", () => {
        render(
            <Badge pulse variant="info">
                Rodando
            </Badge>
        );

        expect(dotOf(screen.getByText("Rodando"))).toBeNull();
    });

    it("não desenha o ponto com asChild, para o filho continuar sendo o único elemento", () => {
        render(
            <Badge asChild dot pulse variant="success">
                <a href="/pr/1">PR #1</a>
            </Badge>
        );

        const link = screen.getByRole("link", { name: "PR #1" });
        expect(link.getAttribute("data-slot")).toBe("badge");
        expect(link.getAttribute("data-variant")).toBe("success");
        expect(link.children).toHaveLength(0);
        expect(dotOf(link)).toBeNull();
    });

    it("cai no tom padrão quando a variante vem nula", () => {
        render(
            <Badge dot variant={null}>
                Novo
            </Badge>
        );

        expect(dotOf(screen.getByText("Novo"))?.className).toContain(
            "bg-primary-foreground"
        );
    });
});
