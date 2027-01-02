import { globalTranslations } from "@repo/internationalization/translations/global";
import { KIT_VERSION } from "@repo/kanban-contract";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard } from "./runCardFixtures";

const BOARD_ID = "agent-board-demo--sample-app";

const { access, nav, kit } = vi.hoisted(() => ({
    access: { effectiveRole: "owner" as string },
    kit: { version: null as number | null },
    nav: { query: "" },
}));

const settingsCopy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.settings;

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
    usePathname: () => "/boards/x/settings",
    useSearchParams: () => new URLSearchParams(nav.query),
    useParams: () => ({ locale: "pt-br", id: BOARD_ID }),
}));
vi.mock("@/shared/hooks/useMyAccount", () => ({
    useMyAccount: () => ({ data: { id: "u1" } }),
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
                repository: { name: "sample-app", defaultBranch: "main" },
                kitVersion: kit.version,
                discoverySettings: { webSearch: true },
                cycleSchedule: null,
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
                updateCycleScheduleMutation: idle,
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
    nav.query = "";
    kit.version = null;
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

describe("BoardSettingsClient kit notice", () => {
    const kitCopy = settingsCopy.kit;

    it("warns when the repository has no kit version, with the update command", () => {
        render(<BoardSettingsClient initialSystem="macos" />);

        const source = within(sectionTitled(settingsCopy.sourceTitle));
        expect(source.getByText(kitCopy.title)).toBeTruthy();
        expect(
            source.getByText(
                "node kit/apply.mjs <pasta do sample-app> --update"
            )
        ).toBeTruthy();
    });

    it("shows nothing when the repository runs the current kit", () => {
        kit.version = KIT_VERSION;
        render(<BoardSettingsClient initialSystem="macos" />);

        expect(screen.queryByText(kitCopy.title)).toBeNull();
    });

    it("shows the warning to someone who cannot reload", () => {
        access.effectiveRole = "viewer";
        render(<BoardSettingsClient initialSystem="macos" />);

        expect(screen.getByText(kitCopy.title)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: settingsCopy.reload })
        ).toBeNull();
    });
});

describe("BoardSettingsClient", () => {
    it("opens on the first category with a help note that says where the setting lives", () => {
        render(<BoardSettingsClient initialSystem="macos" />);

        const note = within(sectionTitled(settingsCopy.sourceTitle)).getByRole(
            "note"
        );
        expect(note.textContent).toContain(settingsCopy.help.source.short);
        expect(
            within(note).getByRole("button", { name: settingsCopy.help.more })
        ).toBeTruthy();
        expect(
            screen.queryByRole("region", { name: settingsCopy.stagesTitle })
        ).toBeNull();
    });

    it("shows the stage table, the sandbox and stage limits together in the stages category", () => {
        nav.query = "section=stages";
        render(<BoardSettingsClient initialSystem="macos" />);

        const titles = screen
            .getAllByRole("heading", { level: 2 })
            .map((heading) => heading.textContent);
        expect(titles).toEqual([
            settingsCopy.stagesTitle,
            settingsCopy.sandbox.title,
            settingsCopy.stageSettings.title,
        ]);
    });

    it("shows only the flow section for ?section=flow", () => {
        nav.query = "section=flow";
        render(<BoardSettingsClient initialSystem="macos" />);

        const titles = screen
            .getAllByRole("heading", { level: 2 })
            .map((heading) => heading.textContent);
        expect(titles).toEqual([settingsCopy.flow.title]);
    });

    it("shows the cycle schedule for ?section=cycle, open to a maintainer and read-only to an operator", () => {
        access.effectiveRole = "maintainer";
        nav.query = "section=cycle";
        const { unmount } = render(
            <BoardSettingsClient initialSystem="macos" />
        );

        const schedule = sectionTitled(settingsCopy.cycle.title);
        expect(
            within(schedule).getByRole("button", {
                name: settingsCopy.cycle.save,
            })
        ).toBeTruthy();
        unmount();

        access.effectiveRole = "operator";
        render(<BoardSettingsClient initialSystem="macos" />);
        expect(
            within(sectionTitled(settingsCopy.cycle.title)).queryByRole(
                "button",
                {
                    name: settingsCopy.cycle.save,
                }
            )
        ).toBeNull();
    });

    it("leaves the flow fields read-only for someone who is not the owner", () => {
        access.effectiveRole = "operator";
        nav.query = "section=flow";
        render(<BoardSettingsClient initialSystem="macos" />);

        const flow = sectionTitled(settingsCopy.flow.title);
        expect(
            (
                within(flow).getByLabelText(
                    settingsCopy.flow.maxStageRetries
                ) as HTMLInputElement
            ).disabled
        ).toBe(true);
        expect(
            within(flow).queryByRole("button", {
                name: (name) => name !== settingsCopy.help.more,
            })
        ).toBeNull();
    });

    it("lists Members and Activity in the menu for a maintainer or above", () => {
        render(<BoardSettingsClient initialSystem="macos" />);

        const menu = screen.getByRole("navigation", {
            name: settingsCopy.menu.label,
        });
        expect(
            within(menu).getByRole("button", {
                name: settingsCopy.menu.members,
            })
        ).toBeTruthy();
        expect(
            within(menu).getByRole("button", {
                name: settingsCopy.menu.activity,
            })
        ).toBeTruthy();
    });

    it("keeps Activity out of the menu for who cannot read it", () => {
        access.effectiveRole = "operator";
        render(<BoardSettingsClient initialSystem="macos" />);

        const menu = screen.getByRole("navigation", {
            name: settingsCopy.menu.label,
        });
        expect(
            within(menu).getByRole("button", {
                name: settingsCopy.menu.members,
            })
        ).toBeTruthy();
        expect(
            within(menu).queryByRole("button", {
                name: settingsCopy.menu.activity,
            })
        ).toBeNull();
    });

    it.each(["maintainer", "operator", "viewer"])(
        "keeps Discord out of the menu and of ?section=chat for a %s",
        (role) => {
            access.effectiveRole = role;
            nav.query = "section=chat";
            render(<BoardSettingsClient initialSystem="macos" />);

            const menu = screen.getByRole("navigation", {
                name: settingsCopy.menu.label,
            });
            expect(
                within(menu).queryByRole("button", {
                    name: settingsCopy.menu.chat,
                })
            ).toBeNull();
            expect(
                screen.queryByRole("region", {
                    name: settingsCopy.chatWebhook.title,
                })
            ).toBeNull();
        }
    );

    it("lists Discord in the menu for the owner", () => {
        render(<BoardSettingsClient initialSystem="macos" />);

        const menu = screen.getByRole("navigation", {
            name: settingsCopy.menu.label,
        });
        expect(
            within(menu).getByRole("button", { name: settingsCopy.menu.chat })
        ).toBeTruthy();
    });

    it("disables the column color selects for who cannot configure the board", () => {
        access.effectiveRole = "operator";
        nav.query = "section=stages";
        render(<BoardSettingsClient initialSystem="macos" />);

        const colors = screen.getByRole("group", {
            name: settingsCopy.stageSettings.colors.title,
        });
        const selects = within(colors).getAllByRole("combobox");
        expect(selects.length).toBeGreaterThan(0);
        for (const select of selects) {
            expect((select as HTMLButtonElement).disabled).toBe(true);
        }
    });
});
