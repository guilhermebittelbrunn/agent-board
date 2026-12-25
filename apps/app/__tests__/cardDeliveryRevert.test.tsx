import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDeliveryRevertDTO,
    CardDTO,
    CardPullRequestDTO,
} from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardDeliveryRevert } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardDeliveryRevert";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({
            mergeDeliveryRevertMutation: {
                mutate: vi.fn(),
                isPending: false,
            },
            syncDeliveryRevertMutation: { mutate: vi.fn(), isPending: false },
        }),
    })
);

vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => `em-${value}`,
    useFormatDisplayTime: () => (value: string) => `as-${value}`,
}));

const DELIVERY_NUMBER = 12;
const REVERT_NUMBER = 15;
const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.cardDetail.pullRequest;
const apiErrors = globalTranslations["pt-br"].packages.utils.apiErrors;

const config = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [
        {
            key: "pr",
            column: "PR",
            command: "/pr",
            model: "opus",
            effort: "low",
            pullRequest: {},
        },
    ],
}).data;

const pullRequest = (
    number: number,
    state: CardPullRequestDTO["state"]
): CardPullRequestDTO => ({
    number,
    url: `https://github.com/acme/app/pull/${number}`,
    title: "Login",
    draft: false,
    state,
    headRef: "revert-12-feat/login",
    baseRef: "main",
    headSha: "sha",
    commits: 1,
    openedAt: "2026-12-24T10:00:00.000Z",
    openedByBoard: true,
    closedAt: null,
    closedByLogin: null,
    mergeability: "clean",
    behindBy: 0,
    checks: [],
    reviews: [],
    checksSummary: "pending",
    reviewsSummary: null,
    pendingComment: false,
    previews: [],
});

const draw = (
    revert: Partial<CardDeliveryRevertDTO>,
    role: "operator" | "viewer" = "operator"
) =>
    render(
        <CardDeliveryRevert
            board={
                {
                    id: "b",
                    config,
                    access: { effectiveRole: role },
                } as unknown as BoardViewDTO
            }
            boardsDictionary={boardsDictionary}
            card={
                {
                    slug: "login",
                    lane: "done",
                    activeRunId: null,
                    pullRequestSyncedAt: null,
                    pullRequest: pullRequest(DELIVERY_NUMBER, "merged"),
                    deliveryRevert: {
                        deliveryNumber: DELIVERY_NUMBER,
                        requestedBy: { login: "ana" },
                        requestedAt: "2026-12-24T10:00:00.000Z",
                        reason: "Quebrou o login.",
                        pullRequest: null,
                        error: null,
                        ...revert,
                    },
                } as unknown as CardDTO
            }
        />
    );

const mergeButton = () =>
    screen.queryByRole("button", { name: copy.actions.merge });
const syncButton = () => screen.queryByRole("button", { name: copy.syncNow });

afterEach(cleanup);

describe("CardDeliveryRevert", () => {
    it("renders nothing for the revert of an earlier delivery", () => {
        const { container } = draw({ deliveryNumber: 9 });

        expect(container.innerHTML).toBe("");
    });

    it("shows who asked, the open pull request and the merge", () => {
        draw({ pullRequest: pullRequest(REVERT_NUMBER, "open") });

        expect(screen.getByText("Motivo: Quebrou o login.")).toBeTruthy();
        expect(screen.getByText("#15")).toBeTruthy();
        expect(mergeButton()).toBeTruthy();
        expect(syncButton()).toBeTruthy();
    });

    it("leaves the viewer everything but the merge", () => {
        draw({ pullRequest: pullRequest(REVERT_NUMBER, "open") }, "viewer");

        expect(mergeButton()).toBeNull();
        expect(syncButton()).toBeTruthy();
    });

    it("shows why GitHub refused and links the original pull request", () => {
        draw({
            error: {
                code: "DELIVERY_REVERT_REJECTED",
                at: "2026-12-24T10:00:00.000Z",
            },
        });

        expect(
            screen.getByText(apiErrors.DELIVERY_REVERT_REJECTED)
        ).toBeTruthy();
        expect(
            screen
                .getByRole("link", { name: "Abrir a PR #12 no GitHub" })
                .getAttribute("href")
        ).toBe("https://github.com/acme/app/pull/12");
    });

    it.each([
        ["merged", "A entrega da PR #12 foi revertida."],
        ["closed", copy.revert.closed],
    ] as const)(
        "says what a %s revert means, without actions",
        (state, text) => {
            draw({ pullRequest: pullRequest(REVERT_NUMBER, state) });

            expect(screen.getByText(text)).toBeTruthy();
            expect(mergeButton()).toBeNull();
        }
    );
});
