import type { CycleDecisionDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RUN_CONFIG } from "./runCardFixtures";

const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);
const { ChangeDecisionDialog } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ChangeDecisionDialog"
);

const boardsDictionary = globalTranslations["pt-br"].apps.app.pages.common
    .boards as never;

const decision = {
    eventId: "e1",
    index: 0,
    slug: "alpha",
    stageKey: "develop",
    decision: "Usar fila",
    why: null,
    alternatives: [],
    product: true,
    at: "2026-11-27T22:00:00.000Z",
    review: null,
} as unknown as CycleDecisionDTO;

const renderDialog = (
    cycle: Parameters<typeof ChangeDecisionDialog>[0]["cycle"]
) =>
    render(
        <ChangeDecisionDialog
            boardsDictionary={boardsDictionary}
            cards={[]}
            config={RUN_CONFIG}
            cycle={cycle}
            decision={decision}
            decisions={[decision]}
            isPending={false}
            onCancel={vi.fn()}
            onConfirm={vi.fn()}
        />
    );

const item = (status: "running" | "done") =>
    ({
        slug: "alpha",
        cardId: "c",
        title: "Alpha",
        status,
        code: null,
        startedAt: null,
        endedAt: null,
    }) as never;

afterEach(cleanup);

describe("ChangeDecisionDialog", () => {
    it("says the spec goes back when the cycle ends while the cycle is running", () => {
        renderDialog({ status: "running", items: [item("running")] });

        expect(
            screen.getByText(
                "Quando o ciclo terminar, Alpha volta para Executando."
            )
        ).toBeTruthy();
    });

    it("keeps saying later for a stopped cycle that still has an item running", () => {
        renderDialog({ status: "stopped", items: [item("running")] });

        expect(
            screen.getByText(
                "Quando o ciclo terminar, Alpha volta para Executando."
            )
        ).toBeTruthy();
    });

    it("says now for a stopped cycle that released the board", () => {
        renderDialog({ status: "stopped", items: [item("done")] });

        expect(
            screen.getByText("Alpha volta para Executando agora.")
        ).toBeTruthy();
    });
});
