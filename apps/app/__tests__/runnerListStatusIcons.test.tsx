import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunnerList } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerList";

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => value,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const runner = (online: boolean) =>
    ({
        id: "runner-abcdef",
        name: "laptop",
        online,
        slots: 1,
        currentRuns: [],
        createdAt: "2026-11-26T10:00:00.000Z",
        lastSeenAt: "2026-11-26T10:00:00.000Z",
        tokenLast4: "abcd",
    }) as never;

afterEach(cleanup);

describe("RunnerList status", () => {
    it.each([
        [true, boardsDictionary.credentials.runners.online],
        [false, boardsDictionary.credentials.runners.offline],
    ])(
        "keeps the status text next to a decorative icon (online=%s)",
        (online, label) => {
            const { container } = render(
                <RunnerList
                    board={{ id: "b", config: { stages: [] } } as never}
                    boardsDictionary={boardsDictionary}
                    canRevoke
                    onRevoke={vi.fn()}
                    runners={[runner(online)]}
                />
            );

            expect(screen.getByText(label)).toBeTruthy();
            const icons = container.querySelectorAll("svg[aria-hidden='true']");
            expect(icons.length).toBeGreaterThanOrEqual(2);
        }
    );
});
