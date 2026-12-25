/** biome-ignore-all lint/style/noMagicNumbers: lengths and instants are the fixtures of these cases. */
import { describe, expect, it } from "vitest";
import {
    type DeliveryObservationEvent,
    deliveryObservationText,
    escapeMarkdownInline,
    formatDeliveryNotesMarkdown,
    MAX_DELIVERY_OBSERVATION,
    pickDeliveryObservation,
} from "../src/deliveryNotes";
import type { RunTrigger } from "../src/run";

const event = (
    overrides: Partial<DeliveryObservationEvent> = {}
): DeliveryObservationEvent => ({
    author: { kind: "agent", name: "observador-tarefa" },
    markdown: "Texto.",
    runId: "run-1",
    createdAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
});

describe("deliveryObservationText", () => {
    it("drops the rule, headings and warning lines and joins the paragraphs", () => {
        const markdown = [
            "---",
            "### Observação",
            "",
            "Primeiro parágrafo.",
            "",
            "Segundo parágrafo.",
            "",
            "⚠️ Rodar a migração antes do deploy.",
        ].join("\n");
        expect(deliveryObservationText(markdown)).toBe(
            "Primeiro parágrafo. Segundo parágrafo."
        );
    });

    it("drops a warning wrapped over several lines until the next blank line", () => {
        const markdown = [
            "Parágrafo de negócio.",
            "",
            "⚠️ **Deploy:** publicar o índice",
            "e rodar a migração",
            "",
            "Outro parágrafo.",
        ].join("\n");
        expect(deliveryObservationText(markdown)).toBe(
            "Parágrafo de negócio. Outro parágrafo."
        );
    });

    it("answers null when the whole observation is a warning that wraps", () => {
        expect(
            deliveryObservationText("⚠️ Aviso\ncontinuação do aviso")
        ).toBeNull();
    });

    it("answers null when nothing is left", () => {
        expect(
            deliveryObservationText("---\n### Observação\n⚠️ Aviso")
        ).toBeNull();
        expect(deliveryObservationText("   ")).toBeNull();
    });

    it("cuts at a word boundary with an ellipsis above the ceiling", () => {
        const text = Array.from({ length: 200 }, () => "palavra").join(" ");
        const result = deliveryObservationText(text) ?? "";
        expect(result.endsWith("palavra…")).toBe(true);
        expect(result.length).toBeLessThanOrEqual(MAX_DELIVERY_OBSERVATION + 1);
    });

    it("keeps a text at the ceiling untouched", () => {
        const text = "a".repeat(MAX_DELIVERY_OBSERVATION);
        expect(deliveryObservationText(text)).toBe(text);
    });
});

describe("pickDeliveryObservation", () => {
    const triggers = (entries: [string, RunTrigger][]) => new Map(entries);

    it("takes the most recent update of a stage command run", () => {
        const result = pickDeliveryObservation(
            [
                event({ markdown: "Antiga.", runId: "r1" }),
                event({
                    markdown: "Nova.",
                    runId: "r2",
                    createdAt: "2026-12-11T10:00:00.000Z",
                }),
            ],
            triggers([
                ["r1", "drag"],
                ["r2", "rerun"],
            ])
        );
        expect(result).toBe("Nova.");
    });

    it.each(["pr_comment", "pr_checks", "pr_conflict", "discard"] as const)(
        "ignores a %s run, so a later report does not replace the observation",
        (trigger) => {
            const result = pickDeliveryObservation(
                [
                    event({ markdown: "Observação.", runId: "r1" }),
                    event({
                        markdown: "Relatório.",
                        runId: "r2",
                        createdAt: "2026-12-12T10:00:00.000Z",
                    }),
                ],
                triggers([
                    ["r1", "drag"],
                    ["r2", trigger],
                ])
            );
            expect(result).toBe("Observação.");
        }
    );

    it("ignores people, unknown runs and events without text", () => {
        const result = pickDeliveryObservation(
            [
                event({
                    author: { kind: "person", userId: "u", login: "l" },
                }),
                event({ runId: "missing" }),
                event({ runId: null }),
                event({ markdown: null }),
            ],
            triggers([["run-1", "drag"]])
        );
        expect(result).toBeNull();
    });

    it("answers null when the latest text is empty after cleaning", () => {
        expect(
            pickDeliveryObservation(
                [event({ markdown: "---\n### Observação" })],
                triggers([["run-1", "drag"]])
            )
        ).toBeNull();
    });
});

describe("escapeMarkdownInline", () => {
    it("escapes the characters that open emphasis, links and HTML and flattens line breaks", () => {
        expect(escapeMarkdownInline("a *b* _c_ [d] `e` <f> \\g\nh")).toBe(
            "a \\*b\\* \\_c\\_ \\[d\\] \\`e\\` \\<f\\> \\\\g h"
        );
    });
});

describe("formatDeliveryNotesMarkdown", () => {
    it("writes the heading and one line per delivery, with and without PR and note", () => {
        const markdown = formatDeliveryNotesMarkdown({
            heading: "Entregas de 10 a 16",
            revertedLabel: "(revertida)",
            deliveries: [
                {
                    title: "Com tudo",
                    pullRequest: {
                        number: 84,
                        url: "https://github.com/o/r/pull/84",
                        merged: true,
                    },
                    observation: "Passa a listar.",
                    reverted: false,
                },
                {
                    title: "Sem PR",
                    pullRequest: null,
                    observation: null,
                    reverted: false,
                },
                {
                    title: "Corrige *negrito* e [link]",
                    pullRequest: {
                        number: 86,
                        url: "https://github.com/o/r/pull/86",
                        merged: true,
                    },
                    observation: null,
                    reverted: true,
                },
            ],
        });
        expect(markdown).toBe(
            [
                "## Entregas de 10 a 16",
                "",
                "- **Com tudo** ([#84](https://github.com/o/r/pull/84)): Passa a listar.",
                "- **Sem PR**",
                "- **Corrige \\*negrito\\* e \\[link\\]** (revertida) ([#86](https://github.com/o/r/pull/86))",
            ].join("\n")
        );
    });
});
