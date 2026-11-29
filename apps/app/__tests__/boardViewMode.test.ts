import { beforeEach, describe, expect, it } from "vitest";
import { resolveBoardViewMode } from "@/shared/lib/boardViewMode";
import { storeBoardViewMode } from "@/shared/lib/boardViewPreference";

const readViewCookie = (): string | null => {
    const match = document.cookie
        .split("; ")
        .find((entry) => entry.startsWith("x-board-view="));
    return match ? match.slice("x-board-view=".length) : null;
};

describe("resolveBoardViewMode", () => {
    it("keeps the two known modes", () => {
        expect(resolveBoardViewMode("list")).toBe("list");
        expect(resolveBoardViewMode("kanban")).toBe("kanban");
    });

    it("falls back to Kanban without a value or with an invalid one", () => {
        expect(resolveBoardViewMode(undefined)).toBe("kanban");
        expect(resolveBoardViewMode(null)).toBe("kanban");
        expect(resolveBoardViewMode("grid")).toBe("kanban");
    });
});

describe("storeBoardViewMode", () => {
    beforeEach(() => {
        // biome-ignore lint/suspicious/noDocumentCookie: o teste limpa o mesmo canal que o código de produção escreve
        document.cookie = "x-board-view=; Max-Age=0; path=/";
    });

    it("writes the choice to the cookie the server reads", () => {
        storeBoardViewMode("list");

        expect(readViewCookie()).toBe("list");
        expect(resolveBoardViewMode(readViewCookie())).toBe("list");
    });
});
