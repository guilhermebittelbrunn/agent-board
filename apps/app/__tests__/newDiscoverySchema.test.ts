import { globalTranslations } from "@repo/internationalization/translations/global";
import { DISCOVERY_CONTEXT_MAX } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { buildDiscardProposalSchema } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/discardProposalSchema";
import {
    buildNewDiscoverySchema,
    newDiscoveryDefaults,
    toCreateDiscoveryRequest,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/newDiscoverySchema";

const dictionary = globalTranslations["pt-br"];
const schema = buildNewDiscoverySchema(dictionary);

describe("new discovery form", () => {
    it("starts with every source, a balanced focus and 5 proposals", () => {
        expect(newDiscoveryDefaults(true)).toEqual({
            sources: ["code", "backlog", "web"],
            focus: "balanced",
            context: "",
            count: 5,
            requestedExecutor: "auto",
        });
    });

    it("leaves the web out of the starting sources when the board turned it off", () => {
        expect(newDiscoveryDefaults(false).sources).toEqual([
            "code",
            "backlog",
        ]);
    });

    it("asks for at least one source, with the dictionary's message", () => {
        const result = schema.safeParse({
            ...newDiscoveryDefaults(true),
            sources: [],
        });

        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.message).toBe(
            "Escolha ao menos um lugar para procurar."
        );
    });

    it("refuses a context over the limit and a count the API does not take", () => {
        const longContext = schema.safeParse({
            ...newDiscoveryDefaults(true),
            context: "a".repeat(DISCOVERY_CONTEXT_MAX + 1),
        });
        const badCount = schema.safeParse({
            ...newDiscoveryDefaults(true),
            count: 4,
        });

        expect(longContext.error?.issues[0]?.message).toContain(
            String(DISCOVERY_CONTEXT_MAX)
        );
        expect(badCount.success).toBe(false);
    });

    it("sends the values as the API expects", () => {
        expect(toCreateDiscoveryRequest(newDiscoveryDefaults(true))).toEqual({
            sources: ["code", "backlog", "web"],
            focus: "balanced",
            context: "",
            count: 5,
            requestedExecutor: "auto",
        });
    });
});

describe("discard proposal form", () => {
    const discardSchema = buildDiscardProposalSchema(dictionary);

    it("requires a reason", () => {
        const result = discardSchema.safeParse({ reason: "   " });

        expect(result.error?.issues[0]?.message).toBe(
            "Escreva o motivo do descarte."
        );
    });

    it("accepts a reason and trims it", () => {
        expect(discardSchema.parse({ reason: "  fora do escopo " })).toEqual({
            reason: "fora do escopo",
        });
    });
});
