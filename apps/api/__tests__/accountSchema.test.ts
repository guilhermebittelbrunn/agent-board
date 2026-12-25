import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { describe, expect, it } from "vitest";
import { parseUpdateAccount } from "@/(shared)/validation/account.schema";

async function codeOf(response: Response): Promise<string> {
    const body = (await response.json()) as { error: { code: string } };
    return body.error.code;
}

describe("parseUpdateAccount", () => {
    it("accepts a partial patch", () => {
        const parsed = parseUpdateAccount({ displayName: "Ana" });
        expect(parsed.ok).toBe(true);
    });

    it("accepts clearing a field with null", () => {
        const parsed = parseUpdateAccount({ phone: null, avatar: null });
        expect(parsed.ok).toBe(true);
    });

    it("refuses an identity field in the body", async () => {
        for (const body of [
            { id: "other-user", displayName: "Ana" },
            { uid: "other-uid", displayName: "Ana" },
            { type: "admin" },
            { email: "someone@else.com" },
        ]) {
            const parsed = parseUpdateAccount(body);
            expect(parsed.ok).toBe(false);
            if (!parsed.ok) {
                expect(await codeOf(parsed.response)).toBe("VALIDATION_FAILED");
                expect(parsed.response.status).toBe(HTTP_STATUS.BAD_REQUEST);
            }
        }
    });

    it("refuses an empty body with a dedicated code", async () => {
        const parsed = parseUpdateAccount({});
        expect(parsed.ok).toBe(false);
        if (!parsed.ok) {
            expect(await codeOf(parsed.response)).toBe(
                "ACCOUNT_NOTHING_TO_UPDATE"
            );
        }
    });

    it("treats an empty preferences object as nothing to update", async () => {
        const parsed = parseUpdateAccount({ preferences: {} });
        expect(parsed.ok).toBe(false);
        if (!parsed.ok) {
            expect(await codeOf(parsed.response)).toBe(
                "ACCOUNT_NOTHING_TO_UPDATE"
            );
        }
    });

    it("validates preferences against the supported values", () => {
        expect(parseUpdateAccount({ preferences: { theme: "dark" } }).ok).toBe(
            true
        );
        expect(
            parseUpdateAccount({ preferences: { locale: "pt-br" } }).ok
        ).toBe(true);
        expect(parseUpdateAccount({ preferences: { theme: "neon" } }).ok).toBe(
            false
        );
        expect(parseUpdateAccount({ preferences: { locale: "fr" } }).ok).toBe(
            false
        );
        expect(
            parseUpdateAccount({ preferences: { colorScheme: "dark" } }).ok
        ).toBe(false);
    });
});

describe("notification preferences", () => {
    it("aceita um subconjunto das chaves, só com booleanos", () => {
        expect(
            parseUpdateAccount({
                preferences: {
                    notifications: { stage_failed: false, browser: true },
                },
            }).ok
        ).toBe(true);
    });

    it("recusa tipo desconhecido e valor que não é booleano", () => {
        expect(
            parseUpdateAccount({
                preferences: { notifications: { welcome: true } },
            }).ok
        ).toBe(false);
        expect(
            parseUpdateAccount({
                preferences: { notifications: { stage_failed: "no" } },
            }).ok
        ).toBe(false);
    });
});

describe("push switches and quiet hours", () => {
    const QUIET = {
        enabled: true,
        start: "22:00",
        end: "07:00",
        timeZone: "America/Sao_Paulo",
    };
    const parses = (notifications: unknown) =>
        parseUpdateAccount({ preferences: { notifications } }).ok;

    it("aceita push parcial e o silêncio completo", () => {
        expect(parses({ push: { pr_opened: true } })).toBe(true);
        expect(parses({ quietHours: QUIET })).toBe(true);
    });

    it.each([
        ["tipo desconhecido", { push: { welcome: true } }],
        ["push não booleano", { push: { pr_opened: "yes" } }],
        ["campo faltando", { quietHours: { ...QUIET, timeZone: undefined } }],
        ["chave extra", { quietHours: { ...QUIET, days: [1] } }],
        ["24:00", { quietHours: { ...QUIET, start: "24:00" } }],
        ["7:00", { quietHours: { ...QUIET, end: "7:00" } }],
        ["fuso vazio", { quietHours: { ...QUIET, timeZone: "" } }],
        ["fuso inexistente", { quietHours: { ...QUIET, timeZone: "Mars/A" } }],
        ["início igual ao fim", { quietHours: { ...QUIET, end: "22:00" } }],
    ])("recusa %s", (_name, notifications) => {
        expect(parses(notifications)).toBe(false);
    });
});
