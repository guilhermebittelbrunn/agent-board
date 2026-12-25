import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO, RunSessionDTO } from "@repo/sdk/src/types";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardCommentForm } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTimeline";
import { CommentDeliveryBadge } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CommentDeliveryBadge";
import { liveCommentOffer } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/liveCommentOffer";
import { RunSessionLog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunSessionLog";
import { withQueryClient } from "./withQueryClient";

const { sessionMock } = vi.hoisted(() => ({ sessionMock: vi.fn() }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardRunSessionById",
    () => ({ useFindCardRunSessionById: () => sessionMock() })
);
vi.mock("@/shared/lib/formatDisplayDateTime", () => ({
    useFormatDisplayDateTime: () => (value: string) => `em-${value}`,
    useFormatDisplayTime: () => (value: string) => `as-${value}`,
}));

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const timelineCopy = boardsDictionary.cardDetail.timeline;
const liveCommentCopy = timelineCopy.liveComment;
const SEND_LIVE = liveCommentCopy.submit;
const PUBLISH = timelineCopy.commentSubmit;

afterEach(cleanup);

const liveCard = (
    run: Partial<NonNullable<CardDTO["activeRun"]>> = {},
    activeRunId = "run-1"
): Pick<CardDTO, "activeRun" | "activeRunId"> => ({
    activeRunId,
    activeRun: {
        id: "run-1",
        phase: "running",
        runnerName: "macbook",
        claimedAt: null,
        startedAt: null,
        notBefore: null,
        acceptsMessages: true,
        ...run,
    },
});

describe("liveCommentOffer", () => {
    it("offers the live send only for a running session that takes messages", () => {
        expect(liveCommentOffer(liveCard(), "operator")).toBe("available");
        expect(liveCommentOffer(liveCard(), "viewer")).toBe("none");
        expect(liveCommentOffer(liveCard({}, "run-2"), "operator")).toBe(
            "none"
        );
        expect(
            liveCommentOffer(liveCard({ phase: "queued" }), "operator")
        ).toBe("none");
        expect(
            liveCommentOffer({ activeRun: null, activeRunId: null }, "operator")
        ).toBe("none");
    });

    it("asks to update the runner, and says nothing about a cloud run", () => {
        expect(
            liveCommentOffer(liveCard({ acceptsMessages: false }), "operator")
        ).toBe("outdated");
        expect(
            liveCommentOffer(
                liveCard({ acceptsMessages: false, runnerName: null }),
                "operator"
            )
        ).toBe("none");
    });
});

const type = (text: string) =>
    fireEvent.change(screen.getByRole("textbox"), {
        target: { value: text },
    });
const click = (name: string) =>
    act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
        await Promise.resolve();
    });

const formProps = { boardId: "b1", boardsDictionary, canAttach: false };

describe("CardCommentForm", () => {
    it("shows only the publish button without a session to send to", () => {
        render(
            <CardCommentForm {...formProps} onComment={vi.fn()} />,
            { wrapper: withQueryClient }
        );

        expect(screen.queryByRole("button", { name: SEND_LIVE })).toBeNull();
        expect(screen.queryByText(liveCommentCopy.hint)).toBeNull();
        expect(screen.queryByText(liveCommentCopy.runnerOutdated)).toBeNull();
    });

    it("shows the outdated runner hint", () => {
        render(
            <CardCommentForm
                {...formProps}
                onComment={vi.fn()}
                runnerOutdated
            />,
            { wrapper: withQueryClient }
        );

        expect(screen.getByText(liveCommentCopy.runnerOutdated)).toBeTruthy();
        expect(screen.queryByRole("button", { name: SEND_LIVE })).toBeNull();
    });

    it("sends each button to its own path and clears the field", async () => {
        const onComment = vi.fn().mockResolvedValue(undefined);
        const onLiveComment = vi.fn().mockResolvedValue(undefined);
        render(
            <CardCommentForm
                {...formProps}
                onComment={onComment}
                onLiveComment={onLiveComment}
            />,
            { wrapper: withQueryClient }
        );

        type("troque a ordem");
        await click(SEND_LIVE);
        await waitFor(() =>
            expect(onLiveComment).toHaveBeenCalledWith({
                markdown: "troque a ordem",
            })
        );
        expect(onComment).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(screen.getByRole("textbox")).toHaveProperty("value", "")
        );

        type("para depois");
        await click(PUBLISH);
        await waitFor(() =>
            expect(onComment).toHaveBeenCalledWith({ markdown: "para depois" })
        );
        expect(onLiveComment).toHaveBeenCalledTimes(1);
    });

    it("keeps the text when the send is refused", async () => {
        const onLiveComment = vi.fn().mockRejectedValue(new Error("refused"));
        render(
            <CardCommentForm
                {...formProps}
                onComment={vi.fn()}
                onLiveComment={onLiveComment}
            />,
            { wrapper: withQueryClient }
        );

        type("troque a ordem");
        await click(SEND_LIVE);
        await waitFor(() => expect(onLiveComment).toHaveBeenCalled());

        expect(screen.getByRole("textbox")).toHaveProperty(
            "value",
            "troque a ordem"
        );
    });

    it("validates an empty text before sending it live", async () => {
        const onLiveComment = vi.fn();
        render(
            <CardCommentForm
                {...formProps}
                onComment={vi.fn()}
                onLiveComment={onLiveComment}
            />,
            { wrapper: withQueryClient }
        );

        await click(SEND_LIVE);

        expect(onLiveComment).not.toHaveBeenCalled();
    });
});

describe("CommentDeliveryBadge", () => {
    it("announces the outcome of a badge that was waiting", () => {
        const { rerender, container } = render(
            <CommentDeliveryBadge
                delivery={{
                    runId: "run-1",
                    status: "pending",
                    deliveredAt: null,
                }}
                liveCommentCopy={liveCommentCopy}
            />
        );
        expect(screen.getByText("Aguardando o agente")).toBeTruthy();

        rerender(
            <CommentDeliveryBadge
                delivery={{
                    runId: "run-1",
                    status: "delivered",
                    deliveredAt: "10:00",
                }}
                liveCommentCopy={liveCommentCopy}
            />
        );

        expect(screen.getByText("Entregue ao agente às as-10:00")).toBeTruthy();
        expect(container.querySelector("[aria-live='polite']")).toBeTruthy();
    });

    it("stays quiet for a settled delivery of the history", () => {
        const { container } = render(
            <CommentDeliveryBadge
                delivery={{
                    runId: "run-1",
                    status: "undelivered",
                    deliveredAt: null,
                }}
                liveCommentCopy={liveCommentCopy}
            />
        );

        expect(
            screen.getByText("Não entregue: vai na próxima execução")
        ).toBeTruthy();
        expect(container.querySelector("[aria-live='polite']")).toBeNull();
    });
});

describe("RunSessionLog message", () => {
    it("shows who sent the message and its text as plain text", () => {
        const session: RunSessionDTO = {
            runId: "run-1",
            recorded: true,
            events: [
                {
                    seq: 1,
                    at: "2026-12-03T10:00:00.000Z",
                    kind: "message",
                    eventId: "e1",
                    author: { login: "octo" },
                    text: "**troque** a ordem",
                },
            ],
            truncated: false,
            droppedCount: 0,
            closed: true,
            expiresAt: null,
        };
        sessionMock.mockReturnValue({
            data: session,
            isLoading: false,
            error: null,
        });

        render(
            <RunSessionLog
                boardId="b1"
                boardsDictionary={boardsDictionary}
                run={
                    {
                        id: "run-1",
                        status: "finished",
                        finishedAt: "2026-12-03T10:01:00.000Z",
                        permissionDenials: 0,
                    } as never
                }
                slug="search-cards"
            />
        );

        expect(screen.getByText("Mensagem de octo")).toBeTruthy();
        expect(screen.getByText("**troque** a ordem")).toBeTruthy();
    });
});
