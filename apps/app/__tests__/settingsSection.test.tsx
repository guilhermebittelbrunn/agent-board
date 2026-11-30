import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SettingsSection } from "@/shared/components/ui/SettingsSection";

afterEach(cleanup);

describe("SettingsSection", () => {
    it("é uma região nomeada pelo h2 do título por padrão", () => {
        render(
            <SettingsSection description="Nome e foto" title="Dados pessoais">
                <button type="button">Salvar</button>
            </SettingsSection>
        );

        const region = screen.getByRole("region", { name: "Dados pessoais" });
        expect(
            screen.getByRole("heading", { level: 2, name: "Dados pessoais" })
        ).toBeTruthy();
        expect(region.textContent).toContain("Nome e foto");
        expect(region.querySelector("button")?.textContent).toBe("Salvar");
    });

    it("rebaixa o título para h3 quando a seção fica sob um subtítulo da página", () => {
        render(
            <SettingsSection headingLevel={3} title="Dados pessoais">
                <button type="button">Salvar</button>
            </SettingsSection>
        );

        const heading = screen.getByRole("heading", {
            level: 3,
            name: "Dados pessoais",
        });
        expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
        expect(
            screen
                .getByRole("region", { name: "Dados pessoais" })
                .getAttribute("aria-labelledby")
        ).toBe(heading.id);
    });

    it("usa o tom padrão quando nada é pedido", () => {
        render(<SettingsSection title="Senha" />);

        expect(
            screen
                .getByRole("region", { name: "Senha" })
                .getAttribute("data-tone")
        ).toBe("default");
    });

    it("marca o tom destrutivo na região", () => {
        render(
            <SettingsSection title="Excluir minha conta" tone="destructive" />
        );

        const region = screen.getByRole("region", {
            name: "Excluir minha conta",
        });
        expect(region.getAttribute("data-tone")).toBe("destructive");
        expect(region.className).toContain("border-destructive");
    });
});
