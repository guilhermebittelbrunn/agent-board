import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardDispatchPauseBanner } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardDispatchPauseBanner";
import { PauseDispatchesDialog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/PauseDispatchesDialog";

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (instant: string) => `em ${instant}`,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const RUNNING_HINT = /^2 rodando agora/;
const RUNNING_HINT_ONE = /^1 rodando agora\. Ela para como/;
const RUNNING_ANYWHERE = /rodando agora/;
const PAUSE = {
    pausedAt: "2026-12-03T13:20:00.000Z",
    pausedBy: { userId: "u1", login: "octo" },
};

afterEach(cleanup);

describe("BoardDispatchPauseBanner", () => {
    const drawBanner = (canResume: boolean, onResume = vi.fn()) => {
        render(
            <BoardDispatchPauseBanner
                boardsDictionary={boardsDictionary}
                canResume={canResume}
                isResuming={false}
                onResume={onResume}
                pause={PAUSE}
            />
        );
        return onResume;
    };

    it("says who paused and when, whatever the role", () => {
        drawBanner(false);

        const status = screen.getByRole("status");
        expect(status.textContent).toContain("Disparos pausados por octo em");
        expect(status.textContent).toContain(PAUSE.pausedAt);
        expect(screen.getByText("octo").getAttribute("translate")).toBe("no");
    });

    it("hides Retomar from who cannot resume", () => {
        drawBanner(false);

        expect(screen.queryByRole("button", { name: "Retomar" })).toBeNull();
    });

    it("resumes from the banner for who can", () => {
        const onResume = drawBanner(true);

        fireEvent.click(screen.getByRole("button", { name: "Retomar" }));

        expect(onResume).toHaveBeenCalledTimes(1);
    });
});

describe("PauseDispatchesDialog", () => {
    const drawDialog = ({
        open = true,
        isPending = false,
        runningCount = 0,
    } = {}) => {
        const onConfirm = vi.fn();
        const onCancel = vi.fn();
        const view = render(
            <PauseDispatchesDialog
                boardsDictionary={boardsDictionary}
                isPending={isPending}
                onCancel={onCancel}
                onConfirm={onConfirm}
                open={open}
                runningCount={runningCount}
            />
        );
        return { onConfirm, onCancel, view };
    };

    it("opens with the option to stop runs unchecked and confirms without stopping", () => {
        const { onConfirm } = drawDialog();

        const checkbox = screen.getByRole("checkbox", {
            name: "Parar também as execuções em andamento",
        });
        expect(checkbox.getAttribute("aria-checked")).toBe("false");

        fireEvent.click(
            screen.getByRole("button", { name: "Pausar disparos" })
        );

        expect(onConfirm).toHaveBeenCalledWith(false);
    });

    it("confirms with stopRuns when the option is checked", () => {
        const { onConfirm } = drawDialog({ runningCount: 2 });

        fireEvent.click(
            screen.getByRole("checkbox", {
                name: "Parar também as execuções em andamento",
            })
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Pausar disparos" })
        );

        expect(screen.getByText(RUNNING_HINT)).toBeTruthy();
        expect(onConfirm).toHaveBeenCalledWith(true);
    });

    it("uses the singular hint when a single run is running", () => {
        drawDialog({ runningCount: 1 });

        expect(screen.getByText(RUNNING_HINT_ONE)).toBeTruthy();
    });

    it("leaves out the running count when nothing runs", () => {
        drawDialog({ runningCount: 0 });

        expect(screen.queryByText(RUNNING_ANYWHERE)).toBeNull();
    });

    it("does not confirm while the request is pending", () => {
        const { onConfirm } = drawDialog({ isPending: true });

        const confirm = screen.getByRole("button", {
            name: "Pausar disparos",
        }) as HTMLButtonElement;
        fireEvent.click(confirm);

        expect(confirm.disabled).toBe(true);
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("cancels without confirming", () => {
        const { onConfirm, onCancel } = drawDialog();

        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("clears the option when it closes and opens again", () => {
        const { view, onCancel, onConfirm } = drawDialog();
        fireEvent.click(
            screen.getByRole("checkbox", {
                name: "Parar também as execuções em andamento",
            })
        );

        view.rerender(
            <PauseDispatchesDialog
                boardsDictionary={boardsDictionary}
                isPending={false}
                onCancel={onCancel}
                onConfirm={onConfirm}
                open={false}
                runningCount={0}
            />
        );
        view.rerender(
            <PauseDispatchesDialog
                boardsDictionary={boardsDictionary}
                isPending={false}
                onCancel={onCancel}
                onConfirm={onConfirm}
                open
                runningCount={0}
            />
        );

        expect(
            screen
                .getByRole("checkbox", {
                    name: "Parar também as execuções em andamento",
                })
                .getAttribute("aria-checked")
        ).toBe("false");
    });
});
