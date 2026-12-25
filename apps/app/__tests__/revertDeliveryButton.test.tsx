import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RevertDeliveryButton } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RevertDeliveryButton";

const { revertMutation, list } = vi.hoisted(() => ({
    revertMutation: { mutate: vi.fn(), isPending: false },
    list: { data: [] as unknown[], isLoading: false, error: null as unknown },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({ revertDeliveryMutation: revertMutation }),
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards",
    () => ({ useListBoardCards: () => list })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.cardDetail.pullRequest.revert;

const card = {
    id: "b__login",
    slug: "login",
    lane: "done",
    pullRequest: { number: 12, state: "merged", baseRef: "main" },
} as unknown as CardDTO;

const draw = (role: "operator" | "viewer" = "operator", shown = card) =>
    render(
        <RevertDeliveryButton
            board={
                {
                    id: "b",
                    access: { effectiveRole: role },
                } as unknown as BoardViewDTO
            }
            boardsDictionary={boardsDictionary}
            card={shown}
        />
    );

const openDialog = () =>
    fireEvent.click(screen.getByRole("button", { name: copy.action }));

beforeEach(() => {
    revertMutation.mutate.mockReset();
    list.data = [];
    list.isLoading = false;
    list.error = null;
});
afterEach(cleanup);

describe("RevertDeliveryButton", () => {
    it("is not there for a viewer or for a card outside Done", () => {
        draw("viewer");
        expect(screen.queryByRole("button")).toBeNull();
        cleanup();

        draw("operator", { ...card, lane: "tasks" });
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("lists the cards that declare they depend on this one", () => {
        list.data = [
            {
                id: "b__export",
                slug: "export",
                title: "Exportar CSV",
                lane: "tasks",
                spec: { dependsOn: ["login"] },
            },
        ];
        draw();
        openDialog();

        expect(screen.getByText("Reverter a PR #12?")).toBeTruthy();
        expect(screen.getByText("Exportar CSV")).toBeTruthy();
    });

    it("says when the dependents could not be read and still lets the person confirm", async () => {
        list.error = new Error("offline");
        draw();
        openDialog();

        expect(screen.getByText(copy.dialog.dependentsError)).toBeTruthy();
        fireEvent.change(screen.getByLabelText(copy.dialog.reasonLabel), {
            target: { value: "Quebrou o login." },
        });
        fireEvent.click(
            screen.getByRole("button", { name: copy.dialog.confirm })
        );

        await waitFor(() =>
            expect(revertMutation.mutate).toHaveBeenCalledWith(
                { card, reason: "Quebrou o login." },
                expect.anything()
            )
        );
    });
});
