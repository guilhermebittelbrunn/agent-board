import { globalTranslations } from "@repo/internationalization/translations/global";
import type {
    RepoSetupDetectionDTO,
    RepositoryVerificationDTO,
} from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectionFixture } from "./fixtures/repoSetupDetection";

const hooks = vi.hoisted(() => ({
    detection: vi.fn(),
    verify: vi.fn(),
    preview: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
    useSearchParams: () => new URLSearchParams("repository=acme/loja"),
}));
vi.mock("@/shared/components/ui/Header", () => ({ Header: () => null }));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepoSetupStep",
    () => ({ RepoSetupStep: () => <p>setup-step</p> })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useRepoSetupDetection",
    () => ({ useRepoSetupDetection: hooks.detection })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useVerifyRepository",
    () => ({ useVerifyRepository: hooks.verify })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/usePreviewBoardImport",
    () => ({ usePreviewBoardImport: hooks.preview })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListImportableRepositories",
    () => ({ useListImportableRepositories: () => ({ data: [] }) })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCrud",
    () => ({
        useBoardCrud: () => ({
            createBoardMutation: { isPending: false, mutate: vi.fn() },
        }),
    })
);

const { NewBoardClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/new/NewBoardClient"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const adminCopy = boardsDictionary.wizard.adminRequired;
const readConfigCopy = boardsDictionary.wizard.readConfig;

const query = (data: unknown, error: unknown = null) => ({
    data,
    error,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
});

const verification = (
    canCreateBoard: boolean,
    board: unknown = null
): RepositoryVerificationDTO =>
    ({
        installation: "installed",
        installUrl: null,
        access: {
            repository: { fullName: "acme/loja" },
            githubRole: canCreateBoard ? "admin" : "maintain",
            board,
            canCreateBoard,
        },
    }) as unknown as RepositoryVerificationDTO;

const ready: RepoSetupDetectionDTO = detectionFixture({ status: "ready" });

const lastPreviewRepository = () => hooks.preview.mock.calls.at(-1)?.[0];

describe("NewBoardClient admin notice", () => {
    beforeEach(() => {
        hooks.preview.mockReturnValue(query(undefined));
    });
    afterEach(() => {
        cleanup();
        for (const hook of Object.values(hooks)) {
            hook.mockReset();
        }
    });

    it("shows the admin notice and skips the preview for a maintain on a ready repository", () => {
        hooks.detection.mockReturnValue(query(ready));
        hooks.verify.mockReturnValue(query(verification(false)));

        render(<NewBoardClient />);

        expect(screen.getByText(adminCopy.alertTitle)).toBeTruthy();
        expect(screen.getByText(adminCopy.copy)).toBeTruthy();
        expect(lastPreviewRepository()).toBeNull();
    });

    it("falls back to the preview when the detection failed, so the API answer is shown", () => {
        hooks.detection.mockReturnValue(query(undefined, new Error("x")));
        hooks.verify.mockReturnValue(query(verification(false)));

        render(<NewBoardClient />);

        expect(screen.queryByText(adminCopy.alertTitle)).toBeNull();
        expect(lastPreviewRepository()).toBe("acme/loja");
    });

    it("says the board exists instead of asking for an admin when it was already created", () => {
        hooks.detection.mockReturnValue(query(ready));
        hooks.verify.mockReturnValue(
            query(verification(false, { boardId: "b1" }))
        );

        render(<NewBoardClient />);

        expect(screen.queryByText(adminCopy.alertTitle)).toBeNull();
        expect(screen.getByText(readConfigCopy.alreadyHasBoard)).toBeTruthy();
    });

    it("keeps an admin on the preview", () => {
        hooks.detection.mockReturnValue(query(ready));
        hooks.verify.mockReturnValue(query(verification(true)));

        render(<NewBoardClient />);

        expect(screen.queryByText(adminCopy.alertTitle)).toBeNull();
        expect(lastPreviewRepository()).toBe("acme/loja");
    });

    it("does not show the admin notice while the repository still needs setup", () => {
        hooks.detection.mockReturnValue(
            query(detectionFixture({ status: "needs_setup" }))
        );
        hooks.verify.mockReturnValue(query(verification(false)));

        render(<NewBoardClient />);

        expect(screen.getByText("setup-step")).toBeTruthy();
        expect(screen.queryByText(adminCopy.alertTitle)).toBeNull();
        expect(lastPreviewRepository()).toBeNull();
    });
});
