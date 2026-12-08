import { globalTranslations } from "@repo/internationalization/translations/global";
import { DISCARD_REASON_MAX } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { buildDiscardCardFormSchema } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/discardCardFormSchema";

const schema = buildDiscardCardFormSchema(globalTranslations["pt-br"]);

describe("buildDiscardCardFormSchema", () => {
    it("trims the reason", () => {
        expect(schema.parse({ reason: "  sem prioridade  " }).reason).toBe(
            "sem prioridade"
        );
    });

    it("refuses an empty reason with the translated message", () => {
        const result = schema.safeParse({ reason: "   " });

        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.message).toBe("Escreva o motivo.");
    });

    it("refuses a reason over the limit", () => {
        const result = schema.safeParse({
            reason: "a".repeat(DISCARD_REASON_MAX + 1),
        });

        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.message).toContain(
            String(DISCARD_REASON_MAX)
        );
    });
});
