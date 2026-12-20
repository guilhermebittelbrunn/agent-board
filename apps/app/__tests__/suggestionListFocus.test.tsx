import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SuggestionList } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SuggestionList";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const AT = "2026-11-26T10:00:00.000Z";
const DRAFTED_BY = /Rascunho criado por octo em/;
const DISMISSED_BY = /Dispensada por octo em/;
const DRAFT_BUTTON = /Criar rascunho/;

type Report = Extract<CardEventViewDTO, { type: "report" }>;

const report = (suggestionStates: Report["suggestionStates"] = {}): Report =>
    ({
        id: "r1",
        suggestions: [
            { title: "Corrigir o toast", body: "Chamado duas vezes." },
            { title: "Cobrir o guard", body: "Sem teste." },
        ],
        suggestionStates,
    }) as unknown as Report;

const noop = vi.fn();

const draw = (
    event: Report,
    handlers: { onDraft?: () => void; onDismiss?: () => void } = {}
) => (
    <SuggestionList
        boardId="b"
        boardsDictionary={boardsDictionary}
        canDecide
        event={event}
        onDismiss={handlers.onDismiss ?? noop}
        onDraft={handlers.onDraft ?? noop}
        pendingKey={null}
    />
);

let frames: [number, FrameRequestCallback][] = [];
let nextFrame = 1;
const cancelFrame = vi.fn((id: number) => {
    frames = frames.filter(([frameId]) => frameId !== id);
});

const flushFrames = () => {
    const pending = frames;
    frames = [];
    for (const [, callback] of pending) {
        callback(0);
    }
};

beforeEach(() => {
    frames = [];
    nextFrame = 1;
    cancelFrame.mockClear();
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
        const id = nextFrame++;
        frames.push([id, callback]);
        return id;
    });
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("SuggestionList focus after a decision", () => {
    it("focuses the drafted status on the frame after the state arrives", () => {
        const view = render(draw(report()));
        fireEvent.click(
            screen.getAllByRole("button", { name: DRAFT_BUTTON })[0]
        );

        view.rerender(
            draw(
                report({
                    0: {
                        status: "drafted",
                        byLogin: "octo",
                        at: AT,
                        draftSlug: "corrigir-o-toast",
                    },
                })
            )
        );
        const status = screen.getByText(DRAFTED_BY)
            .parentElement as HTMLElement;

        expect(document.activeElement).not.toBe(status);
        flushFrames();
        expect(document.activeElement).toBe(status);
        expect(status.getAttribute("tabindex")).toBe("-1");
    });

    it("focuses the dismissed status of the suggestion that was dismissed", () => {
        const view = render(draw(report()));
        fireEvent.click(
            screen.getAllByRole("button", { name: "Dispensar" })[1]
        );

        view.rerender(
            draw(
                report({
                    1: {
                        status: "dismissed",
                        byLogin: "octo",
                        at: AT,
                        draftSlug: null,
                    },
                })
            )
        );
        flushFrames();

        expect(document.activeElement).toBe(
            screen.getByText(DISMISSED_BY).parentElement
        );
    });

    it("does not move focus when no decision was made from this list", () => {
        const view = render(draw(report()));

        view.rerender(
            draw(
                report({
                    0: {
                        status: "dismissed",
                        byLogin: "octo",
                        at: AT,
                        draftSlug: null,
                    },
                })
            )
        );
        flushFrames();

        expect(document.activeElement).toBe(document.body);
    });

    it("focuses only once per decision", () => {
        const view = render(draw(report()));
        fireEvent.click(
            screen.getAllByRole("button", { name: "Dispensar" })[0]
        );
        const dismissed = {
            0: {
                status: "dismissed" as const,
                byLogin: "octo",
                at: AT,
                draftSlug: null,
            },
        };
        view.rerender(draw(report(dismissed)));
        flushFrames();
        (document.activeElement as HTMLElement).blur();

        view.rerender(draw(report({ ...dismissed })));
        flushFrames();

        expect(document.activeElement).toBe(document.body);
    });

    it("cancels the scheduled frame when the list unmounts", () => {
        const view = render(draw(report()));
        fireEvent.click(
            screen.getAllByRole("button", { name: "Dispensar" })[0]
        );
        view.rerender(
            draw(
                report({
                    0: {
                        status: "dismissed",
                        byLogin: "octo",
                        at: AT,
                        draftSlug: null,
                    },
                })
            )
        );
        expect(frames).toHaveLength(1);

        view.unmount();

        expect(cancelFrame).toHaveBeenCalled();
        expect(frames).toHaveLength(0);
    });
});
