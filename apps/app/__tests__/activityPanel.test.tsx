import { cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityPanel } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ActivityPanel";

const FIRST_HEIGHT = 480;
const SMALL_HEIGHT = 100;
const GROWN_HEIGHT = 900;

afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
});

const scrollList = () =>
    screen.getByText("evento").parentElement as HTMLDivElement;

function stubScrollHeight(value: number) {
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
        configurable: true,
        get: () => value,
    });
}

describe("ActivityPanel", () => {
    it("scrolls the list to its end on mount", () => {
        stubScrollHeight(FIRST_HEIGHT);
        render(
            <ActivityPanel scrollKey={1} title="Atividade">
                <p>evento</p>
            </ActivityPanel>
        );

        expect(scrollList().scrollTop).toBe(FIRST_HEIGHT);
    });

    it("scrolls again when the scroll key changes", () => {
        stubScrollHeight(SMALL_HEIGHT);
        const view = render(
            <ActivityPanel scrollKey={1} title="Atividade">
                <p>evento</p>
            </ActivityPanel>
        );
        stubScrollHeight(GROWN_HEIGHT);
        view.rerender(
            <ActivityPanel scrollKey={2} title="Atividade">
                <p>evento</p>
            </ActivityPanel>
        );

        expect(scrollList().scrollTop).toBe(GROWN_HEIGHT);
    });

    it("renders the footer below the list and the title as a heading", () => {
        render(
            <ActivityPanel
                footer={<span>comentar</span>}
                scrollKey={1}
                title="Atividade"
            >
                <p>evento</p>
            </ActivityPanel>
        );

        expect(
            screen.getByRole("heading", { name: "Atividade" })
        ).not.toBeNull();
        expect(screen.getByText("comentar")).not.toBeNull();
    });

    it("sticks beside the main column only in the aside placement", () => {
        const { container } = render(
            <ActivityPanel placement="stacked" scrollKey={1} title="Atividade">
                <p>evento</p>
            </ActivityPanel>
        );

        expect(container.querySelector("section")?.className).not.toContain(
            "sticky"
        );
    });
});

describe("ActivityPanel deep link", () => {
    const scrollIntoView = vi.fn();

    beforeEach(() => {
        scrollIntoView.mockClear();
        Element.prototype.scrollIntoView = scrollIntoView;
        stubScrollHeight(FIRST_HEIGHT);
    });

    const panel = (scrollKey: string | number) => (
        <ActivityPanel scrollKey={scrollKey} title="Atividade">
            <p>evento</p>
            <p id="card-event-e1">relatório</p>
        </ActivityPanel>
    );

    it("scrolls to the event of the hash instead of the end of the list", () => {
        window.history.replaceState(null, "", "/#card-event-e1");
        render(panel(1));

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
        expect(scrollList().scrollTop).toBe(0);
    });

    it("keeps the hash target when StrictMode repeats the effect", () => {
        window.history.replaceState(null, "", "/#card-event-e1");
        render(<StrictMode>{panel(1)}</StrictMode>);

        expect(scrollIntoView).toHaveBeenCalledTimes(2);
        expect(scrollList().scrollTop).toBe(0);
    });

    it("ignores a hash that points outside the panel", () => {
        window.history.replaceState(null, "", "/#fora");
        const outside = document.createElement("div");
        outside.id = "fora";
        document.body.appendChild(outside);
        render(panel(1));
        outside.remove();

        expect(scrollIntoView).not.toHaveBeenCalled();
        expect(scrollList().scrollTop).toBe(FIRST_HEIGHT);
    });

    it("waits for the list to load before scrolling to the hash", () => {
        window.history.replaceState(null, "", "/#card-event-e1");
        const view = render(
            <ActivityPanel scrollKey="loading" title="Atividade">
                <p>evento</p>
            </ActivityPanel>
        );
        expect(scrollIntoView).not.toHaveBeenCalled();

        view.rerender(panel("loaded"));

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it("does not hijack later updates once the hash was used", () => {
        window.history.replaceState(null, "", "/#card-event-e1");
        const view = render(panel(1));
        stubScrollHeight(GROWN_HEIGHT);

        view.rerender(panel(2));

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollList().scrollTop).toBe(GROWN_HEIGHT);
    });

    it("ignores a hash set after the panel mounted", () => {
        const view = render(panel(1));
        window.history.replaceState(null, "", "/#card-event-e1");
        stubScrollHeight(GROWN_HEIGHT);

        view.rerender(panel(2));

        expect(scrollIntoView).not.toHaveBeenCalled();
        expect(scrollList().scrollTop).toBe(GROWN_HEIGHT);
    });

    it("scrolls to a hash target nested deeper inside the panel", () => {
        window.history.replaceState(null, "", "/#card-event-filho");
        render(
            <ActivityPanel scrollKey={1} title="Atividade">
                <p>evento</p>
                <div>
                    <ul>
                        <li id="card-event-filho">sugestão</li>
                    </ul>
                </div>
            </ActivityPanel>
        );

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollList().scrollTop).toBe(0);
    });

    it("goes back to the end when the event count returns to a value already seen", () => {
        window.history.replaceState(null, "", "/#card-event-e1");
        const view = render(panel(1));
        stubScrollHeight(GROWN_HEIGHT);

        view.rerender(panel(2));
        view.rerender(panel(1));

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollList().scrollTop).toBe(GROWN_HEIGHT);
    });

    it("goes to the end on the next change after StrictMode repeated the hash scroll", () => {
        window.history.replaceState(null, "", "/#card-event-e1");
        const view = render(<StrictMode>{panel(1)}</StrictMode>);
        stubScrollHeight(GROWN_HEIGHT);

        view.rerender(<StrictMode>{panel(2)}</StrictMode>);

        expect(scrollIntoView).toHaveBeenCalledTimes(2);
        expect(scrollList().scrollTop).toBe(GROWN_HEIGHT);
    });
});
