import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TextWithCode } from "@/shared/components/ui/TextWithCode";

afterEach(cleanup);

describe("TextWithCode", () => {
    it.each([
        ["Rode `gh auth login`.", ["gh auth login"], "Rode gh auth login."],
        ["`a` ou `b`", ["a", "b"], "a ou b"],
        ["uma ` sem par", [], "uma ` sem par"],
        ["sem crase <b>x</b>", [], "sem crase <b>x</b>"],
    ])("formats %s", (text, codes, content) => {
        const { container } = render(<TextWithCode>{text}</TextWithCode>);

        const spans = [...container.querySelectorAll("code")];
        expect(spans.map((span) => span.textContent)).toEqual(codes);
        expect(
            spans.every((span) => span.getAttribute("translate") === "no")
        ).toBe(true);
        expect(container.textContent).toBe(content);
    });
});
