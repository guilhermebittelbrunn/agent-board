import { globalTranslations } from "@repo/internationalization/translations/global";
import { describe, expect, it } from "vitest";
import { RUNNER_GUIDES } from "@/shared/lib/runnerGuide";

const COMMON = [
    "commandNotFound",
    "gitCredential",
    "claudeCode",
    "oldNode",
    "expiredCode",
    "runnerInTerminal",
    "serviceStaleNode",
];
const LINUX = ["userSystemd", "linger", "sandboxTools", "apparmor"];
const WINDOWS = [
    "outsideWsl",
    "wslVersion",
    "wslSystemd",
    "windowsNode",
    "mountedClone",
    "wslClosed",
];

const idsOf = (system: keyof typeof RUNNER_GUIDES) =>
    RUNNER_GUIDES[system].problems.map((problem) => problem.id);

const allCommands = (system: keyof typeof RUNNER_GUIDES) => {
    const guide = RUNNER_GUIDES[system];
    return [
        ...(guide.wsl ?? []),
        ...guide.prerequisites,
        ...guide.problems,
    ].flatMap((item) => item.commands);
};

describe("RUNNER_GUIDES", () => {
    it("puts each system's problems before the common ones", () => {
        expect(idsOf("macos")).toEqual(COMMON);
        expect(idsOf("linux")).toEqual([...LINUX, ...COMMON]);
        expect(idsOf("windows")).toEqual([...WINDOWS, ...COMMON]);
    });

    it("has a text for every problem and no text without a problem", () => {
        const copy =
            globalTranslations["pt-br"].apps.app.pages.common.boards.credentials
                .register.problems.items;

        expect(Object.keys(copy).sort()).toEqual(
            [...COMMON, ...LINUX, ...WINDOWS].sort()
        );
    });

    it("gives every problem a command, except the expired code", () => {
        for (const system of ["macos", "linux", "windows"] as const) {
            const without = RUNNER_GUIDES[system].problems.filter(
                (problem) => problem.commands.length === 0
            );
            expect(without.map((problem) => problem.id)).toEqual([
                "expiredCode",
            ]);
        }
    });

    it("names a terminal on every Windows command and on no other", () => {
        expect(allCommands("windows").every(({ terminal }) => terminal)).toBe(
            true
        );
        for (const system of ["macos", "linux"] as const) {
            expect(allCommands(system).some(({ terminal }) => terminal)).toBe(
                false
            );
        }
    });

    it("uses PowerShell only for WSL itself", () => {
        const commands = allCommands("windows")
            .filter(({ terminal }) => terminal === "powershell")
            .map(({ command }) => command);

        expect(commands.every((command) => command.startsWith("wsl "))).toBe(
            true
        );
    });
});
