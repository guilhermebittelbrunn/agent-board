/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import { failureSummary } from "../src/report.ts";

const PENDENCIES_WITH_DENIALS = /\*\*Pendências:\*\*.*negadas/;
const job = { command: "/develop", slug: "search-cards" };
const runner = { name: "qa", id: "rnQa01xyz" };

describe("failureSummary denials", () => {
    it("is unchanged without denials", () => {
        expect(failureSummary(job, runner, "exited")).toBe(
            failureSummary(job, runner, "exited", { denials: 0 })
        );
        expect(failureSummary(job, runner, "exited")).not.toContain("negada");
    });

    it("cites the count in the pendencies", () => {
        expect(failureSummary(job, runner, "exited", { denials: 1 })).toContain(
            "1 permissão negada nesta execução"
        );
        const plural = failureSummary(job, runner, "exited", { denials: 3 });
        expect(plural).toContain("3 permissões negadas nesta execução");
        expect(plural).toMatch(PENDENCIES_WITH_DENIALS);
    });
});
