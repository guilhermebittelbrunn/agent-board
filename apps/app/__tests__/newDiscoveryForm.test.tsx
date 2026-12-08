import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewDiscoveryForm } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewDiscoveryForm";
import { runBoard } from "./runCardFixtures";

const CLOUD_OPTION = /^Nuvem/;

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({ useBoardDispatchPause: () => null })
);

const { createMock, successAlertMock, errorAlertMock, optionsState } =
    vi.hoisted(() => ({
        optionsState: { discovery: undefined as unknown },
        createMock: vi.fn(),
        successAlertMock: vi.fn(),
        errorAlertMock: vi.fn(),
    }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardExecutorOptions",
    () => ({
        useFindBoardExecutorOptions: () => ({
            data: optionsState.discovery
                ? { stages: {}, discovery: optionsState.discovery }
                : undefined,
        }),
    })
);

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardDiscovery: {
            create: (...args: unknown[]) => createMock(...args),
        },
    },
}));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: errorAlertMock,
    }),
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.discoveries.new;

const board = (
    overrides: Partial<BoardViewDTO> = {},
    webSearch = true
): BoardViewDTO =>
    ({
        ...runBoard(),
        id: "b1",
        discoverySettings: { webSearch },
        ...overrides,
    }) as BoardViewDTO;

const draw = (
    target = board(),
    options: { hasLiveDiscovery?: boolean; runnerName?: string | null } = {}
) => {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    render(
        <QueryClientProvider client={queryClient}>
            <NewDiscoveryForm
                board={target}
                boardsDictionary={boardsDictionary}
                hasLiveDiscovery={options.hasLiveDiscovery ?? false}
                runnerName={options.runnerName ?? null}
            />
        </QueryClientProvider>
    );
};

const submit = () => screen.getByRole("button", { name: copy.submit });

beforeEach(() => {
    optionsState.discovery = undefined;
    createMock.mockReset();
    successAlertMock.mockReset();
    errorAlertMock.mockReset();
    createMock.mockResolvedValue({ data: {} });
});
afterEach(cleanup);

describe("NewDiscoveryForm", () => {
    it("sends the starting choices: every source, balanced focus and 5 proposals", async () => {
        draw();

        fireEvent.click(submit());

        await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
        expect(createMock).toHaveBeenCalledWith("b1", {
            sources: ["code", "backlog", "web"],
            context: "",
            focus: "balanced",
            count: 5,
            requestedExecutor: "auto",
        });
        await waitFor(() =>
            expect(successAlertMock).toHaveBeenCalledWith(copy.started)
        );
    });

    it("shows the required message and sends nothing when no source is left", async () => {
        draw();
        for (const source of ["code", "backlog", "web"] as const) {
            fireEvent.click(
                screen.getByRole("button", { name: copy.sources[source] })
            );
        }

        fireEvent.click(submit());

        await waitFor(() =>
            expect(screen.getByText(copy.sources.required)).toBeTruthy()
        );
        expect(createMock).not.toHaveBeenCalled();
    });

    it("names each option group by its visible label, not by its options", () => {
        draw();

        const groups = [
            screen.getByRole("toolbar", { name: copy.sources.label }),
            screen.getByRole("radiogroup", { name: copy.focus.label }),
            screen.getByRole("radiogroup", { name: copy.count.label }),
        ];

        for (const group of groups) {
            expect(group.className).toContain("w-fit");
        }
    });

    it("leaves web search out and disabled when the board turned it off", () => {
        draw(board({}, false));

        const web = screen.getByRole("button", { name: copy.sources.web });

        expect((web as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText(copy.sources.webOff)).toBeTruthy();
    });

    it("disables the submit and explains it while another discovery is live", () => {
        draw(board(), { hasLiveDiscovery: true });

        expect((submit() as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText(copy.alreadyRunning)).toBeTruthy();
    });

    it("disables the submit and warns when the person has no runner", () => {
        draw(board({ executor: null }));

        expect((submit() as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText(copy.noRunner)).toBeTruthy();
    });

    it("disables the submit and warns when the options say nothing serves the person", () => {
        optionsState.discovery = { local: null, cloud: false };
        draw(board({ executor: "cloud" }));

        expect((submit() as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText(copy.noRunner)).toBeTruthy();
    });

    it("lets a person with only a scheduled task start a discovery, and says it runs in the cloud", () => {
        optionsState.discovery = { local: null, cloud: true };
        draw(board({ executor: "cloud" }));

        expect((submit() as HTMLButtonElement).disabled).toBe(false);
        expect(screen.queryByText(copy.noRunner)).toBeNull();
        expect(
            screen.getByText(
                "Roda /spec na nuvem, na sua tarefa agendada de Rascunhos."
            )
        ).toBeTruthy();
        expect(screen.queryByRole("radio", { name: CLOUD_OPTION })).toBeNull();
    });

    it("offers the choice when both executors serve, and sends it", async () => {
        optionsState.discovery = { local: "ready", cloud: true };
        draw(board({ executor: "local" }), { runnerName: "notebook" });

        fireEvent.click(screen.getByRole("radio", { name: CLOUD_OPTION }));
        fireEvent.click(submit());

        await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
        expect(createMock.mock.calls[0]?.[1]).toMatchObject({
            requestedExecutor: "cloud",
        });
    });

    it("keeps the submit enabled when a local runner serves the person", () => {
        draw(board({ executor: "local" }), { runnerName: "notebook" });

        expect((submit() as HTMLButtonElement).disabled).toBe(false);
        expect(screen.queryByText(copy.noRunner)).toBeNull();
    });

    it("keeps the choices and shows the API error when the API refuses", async () => {
        createMock.mockRejectedValue(
            Object.assign(new Error("DISCOVERY_ALREADY_RUNNING"), {
                isAxiosError: true,
                response: {
                    status: 409,
                    data: { error: { code: "DISCOVERY_ALREADY_RUNNING" } },
                },
            })
        );
        draw();
        fireEvent.click(screen.getByRole("button", { name: copy.sources.web }));

        fireEvent.click(submit());

        await waitFor(() => expect(errorAlertMock).toHaveBeenCalled());
        expect(successAlertMock).not.toHaveBeenCalled();
        expect(
            screen
                .getByRole("button", { name: copy.sources.web })
                .getAttribute("data-state")
        ).toBe("off");
    });
});
