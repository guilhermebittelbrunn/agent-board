import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardBlocker } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { blockerMessage } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardBlockerMessage";

const dictionary = globalTranslations["pt-br"].apps.app.pages.common.boards;
const message = (blocker: CardBlocker) => blockerMessage(blocker, dictionary);

describe("blockerMessage", () => {
    it("names the line of a YAML error", () => {
        expect(
            message({
                reason: "frontmatter_invalid",
                error: {
                    code: "yaml_invalid",
                    message: "Missing closing quote",
                    line: 3,
                },
            })
        ).toBe("Frontmatter inválido na linha 3");
    });

    it("names the missing field when there is no line", () => {
        expect(
            message({
                reason: "frontmatter_invalid",
                error: { code: "status_missing", message: null, line: null },
            })
        ).toBe("Frontmatter inválido: falta o campo status");
        expect(
            message({
                reason: "frontmatter_invalid",
                error: { code: "id_missing", message: null, line: null },
            })
        ).toBe("Frontmatter inválido: falta o campo id");
    });

    it("says the status, the dependency and where it is missing", () => {
        expect(message({ reason: "status_blocked", status: "deferred" })).toBe(
            "Bloqueada: status Adiada"
        );
        expect(
            message({
                reason: "dependency_pending",
                slug: "slack-alerts",
                status: "proposed",
            })
        ).toBe("Depende de slack-alerts (Proposta)");
        expect(
            message({
                reason: "dependency_pending",
                slug: "slack-alerts",
                status: null,
            })
        ).toBe("Depende de slack-alerts (frontmatter inválido)");
        expect(
            message({ reason: "dependency_missing", slug: "ghost-spec" })
        ).toBe("Depende de ghost-spec, que não está no backlog");
    });

    it("keeps a status the contract does not know as the file wrote it", () => {
        expect(message({ reason: "status_blocked", status: "parked" })).toBe(
            "Bloqueada: status parked"
        );
    });
});
