import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunnerRegistrationPanel } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerRegistrationPanel";

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => value,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const registerCopy = boardsDictionary.credentials.register;
const API = "https://agent-board-api.example";

function renderPanel(
    overrides: Partial<Parameters<typeof RunnerRegistrationPanel>[0]> = {}
) {
    return render(
        <RunnerRegistrationPanel
            apiUrl={API}
            boardsDictionary={boardsDictionary}
            canGenerate
            expired={false}
            hasRunners={false}
            initialSystem="macos"
            isGenerating={false}
            onGenerate={() => null}
            registeredName={null}
            registration={null}
            {...overrides}
        />
    );
}

afterEach(cleanup);

const plain = (text: string) => text.replaceAll("`", "");

/** A sentence with commands is split by its `<code>` spans, so it is matched by paragraph. */
const paragraph = (text: string) => (_: string, element: Element | null) =>
    element?.tagName === "P" && element.textContent === plain(text);

const queryParagraph = (text: string) => screen.queryByText(paragraph(text));

/** Radix selects a tab on mouse down. */
const openTab = (name: string) =>
    fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

const tabs = registerCopy.systems.tabs;
const REGISTRATION = {
    code: "KQ7M-4XPD",
    expiresAt: "2026-11-27T21:10:00.000Z",
};
const REGISTER_COMMAND = `agent-board-runner register KQ7M-4XPD --api ${API}`;
const generateButtons = () =>
    screen.queryAllByRole("button", { name: registerCopy.generate });
const numberedFrom = () =>
    document.querySelector("ol[start]")?.getAttribute("start");

describe("RunnerRegistrationPanel", () => {
    it("walks a first runner through every step, each with why it exists", () => {
        renderPanel();

        expect(
            screen.getByRole("heading", { name: registerCopy.title })
        ).toBeTruthy();
        for (const step of [
            registerCopy.prerequisites,
            registerCopy.install,
            registerCopy.registerStep,
            registerCopy.startStep,
            { ...registerCopy.service, why: registerCopy.service.why.macos },
            registerCopy.parallel,
            registerCopy.update,
        ]) {
            expect(screen.getByText(step.title)).toBeTruthy();
            expect(queryParagraph(step.why)).toBeTruthy();
        }
        for (const command of [
            "git clone https://github.com/guilhermebittelbrunn/agent-board.git && cd agent-board",
            "pnpm install && pnpm --filter runner install-bin",
            "agent-board-runner start",
        ]) {
            expect(screen.getByText(command)).toBeTruthy();
        }
        expect(screen.getByText(registerCopy.registerStep.hint)).toBeTruthy();
    });

    it("shows the register command with the code and this board's API once a code exists", () => {
        renderPanel({ registration: REGISTRATION });

        expect(screen.getByText(REGISTER_COMMAND)).toBeTruthy();
        expect(screen.getByText(registerCopy.waiting)).toBeTruthy();
    });

    it("opens on the viewer's system", () => {
        renderPanel({ initialSystem: "windows" });

        expect(
            screen
                .getByRole("tab", { name: tabs.windows })
                .getAttribute("aria-selected")
        ).toBe("true");
        expect(screen.getByText(registerCopy.wsl.title)).toBeTruthy();
    });

    it.each([
        ["macos", false],
        ["linux", false],
        ["windows", true],
    ] as const)(
        "shows only what %s needs, with the terminal named where there are two",
        (system, isWindows) => {
            renderPanel({ initialSystem: system });

            expect(
                queryParagraph(registerCopy.service.why[system])
            ).toBeTruthy();
            expect(screen.queryByText("brew install git gh") !== null).toBe(
                system === "macos"
            );
            expect(screen.queryByText("wsl --install") !== null).toBe(
                isWindows
            );
            expect(
                screen.queryByText(registerCopy.service.linger) !== null
            ).toBe(system === "linux");
            expect(
                screen.queryAllByText(registerCopy.terminals.powershell)
                    .length > 0
            ).toBe(isWindows);
            expect(
                screen.queryAllByText(registerCopy.terminals.wsl).length > 0
            ).toBe(isWindows);
            expect(numberedFrom()).toBe(isWindows ? "4" : "3");
            expect(generateButtons()).toHaveLength(1);
        }
    );

    it("keeps the code and its deadline across the three tabs without asking for another", () => {
        const onGenerate = vi.fn();
        renderPanel({ registration: REGISTRATION, onGenerate });

        for (const name of [tabs.linux, tabs.windows, tabs.macos]) {
            openTab(name);
            expect(screen.getByText(REGISTER_COMMAND)).toBeTruthy();
            expect(
                screen.getByText(
                    registerCopy.expiresAt.replace(
                        "{time}",
                        REGISTRATION.expiresAt
                    )
                )
            ).toBeTruthy();
        }
        expect(onGenerate).not.toHaveBeenCalled();
    });

    it("folds the first-time steps for someone who already has a runner, across tabs", () => {
        renderPanel({ hasRunners: true });

        expect(
            screen.getByRole("heading", { name: registerCopy.titleAnother })
        ).toBeTruthy();
        expect(queryParagraph(registerCopy.install.why)).toBeNull();
        expect(queryParagraph(registerCopy.startStep.why)).toBeTruthy();
        expect(numberedFrom()).toBe("3");

        fireEvent.click(
            screen.getByRole("button", { name: registerCopy.firstTime })
        );
        expect(queryParagraph(registerCopy.install.why)).toBeTruthy();

        openTab(tabs.windows);
        expect(queryParagraph(registerCopy.install.why)).toBeTruthy();
        expect(screen.getByText(registerCopy.wsl.title)).toBeTruthy();
    });

    it("lists the problems of the open tab, with cause and command inside each", () => {
        const items = registerCopy.problems.items;
        renderPanel({ initialSystem: "windows" });

        expect(screen.queryByText(items.apparmor.title)).toBeNull();
        fireEvent.click(
            screen.getByRole("button", {
                name: new RegExp(items.wslVersion.title),
            })
        );
        expect(screen.getByText("wsl --set-version Ubuntu 2")).toBeTruthy();
    });
});
