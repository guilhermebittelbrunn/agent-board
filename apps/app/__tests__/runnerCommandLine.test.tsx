import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunnerCommandLine } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerCommandLine";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const registerCopy = boardsDictionary.credentials.register;

const KIT_LABELS = {
    copy: "Copiar kit",
    copied: "Kit copiado",
    copyFailed: "Falhou ao copiar o kit",
    copyAria: "Copiar o comando do kit",
};
const COMMAND = "node kit/apply.mjs ../meu-repositorio";
const COPY_FEEDBACK_MS = 2000;

function mockClipboard(writeText: (text: string) => Promise<void>) {
    Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
    });
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("RunnerCommandLine", () => {
    it("usa os rótulos do registro de runner quando o chamador não passa labels", () => {
        render(
            <RunnerCommandLine
                boardsDictionary={boardsDictionary}
                command={COMMAND}
            />
        );

        const button = screen.getByRole("button");
        expect(button.getAttribute("aria-label")).toContain(COMMAND);
        expect(button.textContent).toBe(registerCopy.copy);
    });

    it("usa os rótulos do chamador no botão e no nome acessível", () => {
        render(
            <RunnerCommandLine
                boardsDictionary={boardsDictionary}
                command={COMMAND}
                labels={KIT_LABELS}
            />
        );

        const button = screen.getByRole("button", {
            name: KIT_LABELS.copyAria,
        });
        expect(button.textContent).toBe(KIT_LABELS.copy);
        expect(screen.getByText(COMMAND).tagName).toBe("CODE");
    });

    it("anuncia o rótulo de copiado do chamador e volta ao estado inicial", async () => {
        vi.useFakeTimers();
        const writeText = vi.fn().mockResolvedValue(undefined);
        mockClipboard(writeText);
        render(
            <RunnerCommandLine
                boardsDictionary={boardsDictionary}
                command={COMMAND}
                labels={KIT_LABELS}
            />
        );

        await act(() => {
            fireEvent.click(
                screen.getByRole("button", { name: KIT_LABELS.copyAria })
            );
        });

        expect(writeText).toHaveBeenCalledWith(COMMAND);
        expect(screen.getByRole("status").textContent).toBe(KIT_LABELS.copied);

        await act(() => {
            vi.advanceTimersByTime(COPY_FEEDBACK_MS);
        });

        expect(screen.getByRole("status").textContent).toBe("");
    });

    it("anuncia a falha com o rótulo do chamador quando a área de transferência recusa", async () => {
        mockClipboard(vi.fn().mockRejectedValue(new Error("denied")));
        render(
            <RunnerCommandLine
                boardsDictionary={boardsDictionary}
                command={COMMAND}
                labels={KIT_LABELS}
            />
        );

        await act(() => {
            fireEvent.click(
                screen.getByRole("button", { name: KIT_LABELS.copyAria })
            );
        });

        expect(screen.getByRole("status").textContent).toBe(
            KIT_LABELS.copyFailed
        );
    });
});
