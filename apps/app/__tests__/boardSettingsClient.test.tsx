import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard } from "./runCardFixtures";

const BOARD_ID = "agent-board-demo--sample-app";

const { access } = vi.hoisted(() => ({
    access: { effectiveRole: "owner" as string },
}));

const settingsCopy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.settings;

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    useParams: () => ({ locale: "pt-br", id: BOARD_ID }),
}));
vi.mock("@/shared/components/ui/Header", () => ({ Header: () => null }));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav",
    () => ({ BoardSectionNav: () => null })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardById",
    () => ({
        useFindBoardById: () => ({
            data: {
                ...runBoard(),
                id: BOARD_ID,
                name: "sample-app",
                configSource: {
                    path: ".kanban/board.yml",
                    ref: "main",
                    sha: "d84e71cabcdef",
                    readAt: "2026-11-30T18:19:00.000Z",
                },
                discoverySettings: { webSearch: true },
                flowSettings: {
                    maxStageRetries: { value: 2, source: "yml", yml: 2 },
                    autoResolveConflicts: {
                        value: true,
                        source: "yml",
                        yml: true,
                    },
                },
                access: {
                    role: access.effectiveRole,
                    githubRole: "admin",
                    effectiveRole: access.effectiveRole,
                    checkedAt: null,
                },
            },
            isLoading: false,
            error: null,
        }),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCrud",
    () => {
        const idle = {
            isPending: false,
            mutate: vi.fn(),
            mutateAsync: vi.fn(),
        };
        return {
            useBoardCrud: () => ({
                reloadBoardMutation: { ...idle, data: undefined },
                updateStageSettingsMutation: idle,
                updateDiscoverySettingsMutation: idle,
                updateFlowSettingsMutation: idle,
            }),
        };
    }
);

const { BoardSettingsClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/settings/BoardSettingsClient"
);

const sectionTitled = (title: string) =>
    screen.getByRole("region", { name: title });

beforeEach(() => {
    access.effectiveRole = "owner";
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

describe("BoardSettingsClient", () => {
    it("opens each section with a help note that says where the setting lives", () => {
        render(<BoardSettingsClient />);

        const notes = screen.getAllByRole("note");
        const helpTexts = notes.map((note) => note.textContent ?? "");
        for (const help of Object.values(settingsCopy.help)) {
            expect(helpTexts.some((text) => text.includes(help))).toBe(true);
        }
        expect(
            within(sectionTitled(settingsCopy.sourceTitle)).getByRole("note")
        ).toBeTruthy();
        expect(
            within(sectionTitled(settingsCopy.stagesTitle)).getByRole("note")
        ).toBeTruthy();
        expect(
            within(sectionTitled(settingsCopy.flow.title)).getByRole("note")
        ).toBeTruthy();
    });

    it("places the flow section between the stage limits and the specs", () => {
        render(<BoardSettingsClient />);

        const titles = screen
            .getAllByRole("heading", { level: 2 })
            .map((heading) => heading.textContent);
        const flowAt = titles.indexOf(settingsCopy.flow.title);

        expect(flowAt).toBeGreaterThan(0);
        expect(titles[flowAt - 1]).toBe(settingsCopy.stageSettings.title);
        expect(titles[flowAt + 1]).toBe(settingsCopy.specs.title);
    });

    it("leaves the flow fields read-only for someone who is not the owner", () => {
        access.effectiveRole = "operator";
        render(<BoardSettingsClient />);

        const flow = sectionTitled(settingsCopy.flow.title);
        expect(
            (
                within(flow).getByLabelText(
                    settingsCopy.flow.maxStageRetries
                ) as HTMLInputElement
            ).disabled
        ).toBe(true);
        expect(within(flow).queryByRole("button")).toBeNull();
    });
});
