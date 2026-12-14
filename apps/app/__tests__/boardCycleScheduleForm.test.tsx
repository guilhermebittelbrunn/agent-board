/** biome-ignore-all lint/style/noMagicNumbers: days and counts of the schedule are the fixtures of these cases. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO, CycleScheduleDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard } from "./runCardFixtures";

const zone = vi.hoisted(() => ({
    current: "America/Sao_Paulo" as string | undefined,
}));
vi.mock("@/shared/providers/DisplayTimeZoneProvider", () => ({
    useDisplayTimeZone: () => zone.current,
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

const { BoardCycleScheduleForm } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCycleScheduleForm"
);

const OWNER_LINE = /Roda com a credencial/;
const NEXT_LINE = /Próximo ciclo:/;
const REFUSED_LINE = /não começou\. Nenhum runner seu está online/;
const OWNER_LOST_LINE = /Desligada porque @octocat perdeu o papel no board/;
const TAKE_OVER_LINE = /passa a rodar com a sua credencial/;
const NO_EXECUTOR_LINE = /Você não tem runner online/;
const READ_ONLY_LINE = /Só maintainer ou owner muda a agenda\./;

const dictionary = globalTranslations["pt-br"];
const boardsDictionary = dictionary.apps.app.pages.common.boards;

const SAVED: CycleScheduleDTO = {
    enabled: true,
    time: "22:00",
    days: [1, 2, 3, 4, 5],
    specCount: 3,
    timeZone: "America/Sao_Paulo",
    options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
    ownerUserId: "u1",
    ownerLogin: "octocat",
    armedAt: "2026-12-07T12:00:00.000Z",
    disabledReason: null,
    lastRun: null,
    nextRunAt: "2026-12-09T01:00:00.000Z",
    updatedAt: "2026-12-07T12:00:00.000Z",
};

const board = (
    cycleSchedule: CycleScheduleDTO | null,
    executor: BoardViewDTO["executor"] = "local"
): BoardViewDTO =>
    ({
        ...runBoard({ executor }),
        id: "b1",
        cycleSchedule,
    }) as BoardViewDTO;

function draw(
    cycleSchedule: CycleScheduleDTO | null,
    {
        canEdit = true,
        currentUserId = "u1",
        executor = "local",
    }: {
        canEdit?: boolean;
        currentUserId?: string;
        executor?: BoardViewDTO["executor"];
    } = {}
) {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
        <BoardCycleScheduleForm
            board={board(cycleSchedule, executor)}
            boardsDictionary={boardsDictionary}
            canEdit={canEdit}
            currentUserId={currentUserId}
            isSaving={false}
            onSave={onSave}
        />
    );
    return { onSave };
}

beforeEach(() => {
    zone.current = "America/Sao_Paulo";
    globalThis.ResizeObserver ??= class {
        observe() {
            return;
        }
        unobserve() {
            return;
        }
        disconnect() {
            return;
        }
    };
});
afterEach(cleanup);

describe("BoardCycleScheduleForm", () => {
    it("starts off with the defaults and no status when no schedule was saved", () => {
        draw(null);

        expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe(
            "false"
        );
        expect(
            (screen.getByLabelText("Horário") as HTMLInputElement).value
        ).toBe("22:00");
        expect(
            (screen.getByLabelText("Specs por ciclo") as HTMLInputElement).value
        ).toBe("3");
        expect(screen.queryByText(OWNER_LINE)).toBeNull();
    });

    it("sends the form with the zone of the browser", async () => {
        const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        zone.current = browserZone;
        const { onSave } = draw(null);

        fireEvent.click(screen.getByRole("switch"));
        fireEvent.change(screen.getByLabelText("Specs por ciclo"), {
            target: { value: "4" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Salvar agenda" }));

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith({
                enabled: true,
                time: "22:00",
                days: [1, 2, 3, 4, 5],
                specCount: 4,
                timeZone: browserZone,
                options: {
                    until: "pull_request",
                    concurrency: 1,
                    onFailure: "skip",
                },
            })
        );
    });

    it("shows the message on the field and sends nothing when no day is left", async () => {
        const { onSave } = draw(SAVED);

        for (const day of [
            "Segunda-feira",
            "Terça-feira",
            "Quarta-feira",
            "Quinta-feira",
            "Sexta-feira",
        ]) {
            fireEvent.click(screen.getByRole("button", { name: day }));
        }
        fireEvent.click(screen.getByRole("button", { name: "Salvar agenda" }));

        expect(await screen.findByText("Marque ao menos um dia.")).toBeTruthy();
        expect(onSave).not.toHaveBeenCalled();
    });

    it("shows the owner, the next run and the last run by outcome", () => {
        draw({
            ...SAVED,
            lastRun: {
                slot: "2026-12-08T01:00:00.000Z",
                outcome: "refused",
                code: "RUN_EXECUTOR_UNAVAILABLE",
                cycleId: null,
                at: "2026-12-08T01:00:05.000Z",
            },
        });

        expect(
            screen.getByText("Roda com a credencial de @octocat.")
        ).toBeTruthy();
        expect(screen.getByText(NEXT_LINE)).toBeTruthy();
        expect(screen.getByText(REFUSED_LINE)).toBeTruthy();
    });

    it("says the schedule went off when the owner lost the role", () => {
        draw({ ...SAVED, enabled: false, disabledReason: "owner_lost" });

        expect(screen.getByText(OWNER_LOST_LINE)).toBeTruthy();
    });

    it("warns that saving takes over the schedule of someone else", () => {
        draw(SAVED, { currentUserId: "u2" });

        expect(
            screen.getByText(
                "Ao salvar, o ciclo agendado passa a rodar com a sua credencial."
            )
        ).toBeTruthy();
    });

    it("does not warn the owner about taking over", () => {
        draw(SAVED, { currentUserId: "u1" });

        expect(screen.queryByText(TAKE_OVER_LINE)).toBeNull();
    });

    it("warns when the reader has nothing to run the first stage", () => {
        draw(SAVED, { executor: null });

        expect(screen.getByText(NO_EXECUTOR_LINE)).toBeTruthy();
    });

    it("is read-only without the save button for someone who cannot edit", () => {
        draw(SAVED, { canEdit: false });

        expect(screen.getByRole("switch").hasAttribute("disabled")).toBe(true);
        expect(
            (screen.getByLabelText("Horário") as HTMLInputElement).disabled
        ).toBe(true);
        expect(
            screen.queryByRole("button", { name: "Salvar agenda" })
        ).toBeNull();
        expect(screen.getByText(READ_ONLY_LINE)).toBeTruthy();
    });

    it("shows the editor the zone the save will write, not the stored one", () => {
        zone.current = "Europe/Lisbon";
        draw({ ...SAVED, timeZone: "America/Sao_Paulo" });

        expect(screen.getByText("Horário de Europe/Lisbon.")).toBeTruthy();
        expect(screen.queryByText("Horário de America/Sao_Paulo.")).toBeNull();
    });

    it("sends the zone shown to the editor even when the saved one differs", async () => {
        zone.current = "Europe/Lisbon";
        const { onSave } = draw({ ...SAVED, timeZone: "America/Sao_Paulo" });

        fireEvent.change(screen.getByLabelText("Specs por ciclo"), {
            target: { value: "4" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Salvar agenda" }));

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith(
                expect.objectContaining({ timeZone: "Europe/Lisbon" })
            )
        );
    });

    it("shows the saved zone to someone who can only read", () => {
        zone.current = "Europe/Lisbon";
        draw({ ...SAVED, timeZone: "America/Sao_Paulo" }, { canEdit: false });

        expect(screen.getByText("Horário de America/Sao_Paulo.")).toBeTruthy();
    });

    it("names the group of days for assistive technology", () => {
        draw(SAVED);

        expect(screen.getByRole("toolbar", { name: "Dias" })).toBeTruthy();
    });
});
