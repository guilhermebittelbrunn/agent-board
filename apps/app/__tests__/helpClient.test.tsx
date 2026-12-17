import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/shared/components/ui/Header", () => ({
    Header: () => null,
}));

const { HelpClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/help/HelpClient"
);
const { getDictionary } = await import("@repo/internationalization/client");

afterEach(cleanup);

const faq = () => getDictionary().dictionary.apps.app.pages.common.help.faq;

describe("HelpClient", () => {
    it("lists every question of the dictionary with its answer closed", () => {
        render(<HelpClient />);

        for (const item of faq()) {
            const trigger = screen.getByRole("button", { name: item.question });
            expect(trigger.getAttribute("aria-expanded")).toBe("false");
        }
    });

    it("opens one answer at a time", () => {
        render(<HelpClient />);
        const [first, second] = faq();

        fireEvent.click(screen.getByRole("button", { name: first.question }));
        expect(screen.getByText(first.answer)).not.toBeNull();

        fireEvent.click(screen.getByRole("button", { name: second.question }));
        expect(
            screen
                .getByRole("button", { name: first.question })
                .getAttribute("aria-expanded")
        ).toBe("false");
        expect(screen.getByText(second.answer)).not.toBeNull();
    });
});
