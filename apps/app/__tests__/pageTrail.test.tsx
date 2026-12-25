import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PageTrail } from "@/shared/components/ui/PageTrail";

afterEach(cleanup);

const steps = [
    { label: "Boards", href: "/pt-br/boards" },
    { label: "sample-app", href: "/pt-br/boards/b1" },
    { label: "Ciclos", href: "/pt-br/boards/b1/cycles" },
];

describe("PageTrail", () => {
    it("marks the last step as current even when it has an href", () => {
        render(<PageTrail steps={steps} />);

        expect(screen.getByText("Ciclos").getAttribute("aria-current")).toBe(
            "page"
        );
        expect(screen.queryByRole("link", { name: "Ciclos" })).toBeNull();
        expect(screen.getAllByRole("link")).toHaveLength(2);
    });

    it("reports the href of the clicked step", () => {
        const onStepClick = vi.fn(
            (event: { preventDefault: () => void }, _href: string) =>
                event.preventDefault()
        );
        render(<PageTrail onStepClick={onStepClick} steps={steps} />);

        fireEvent.click(screen.getByRole("link", { name: "sample-app" }));

        expect(onStepClick.mock.calls[0]?.[1]).toBe("/pt-br/boards/b1");
    });
});
