import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ActivityPanel } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ActivityPanel";

const FIRST_HEIGHT = 480;
const SMALL_HEIGHT = 100;
const GROWN_HEIGHT = 900;

afterEach(cleanup);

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
