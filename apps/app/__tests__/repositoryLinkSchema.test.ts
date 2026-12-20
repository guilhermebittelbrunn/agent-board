import { describe, expect, it } from "vitest";
import { parseRepositoryLink } from "../app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/repositoryLinkSchema";

describe("parseRepositoryLink", () => {
    it.each([
        ["acme/loja", "acme/loja"],
        ["https://github.com/acme/loja", "acme/loja"],
        ["github.com/acme/loja.git", "acme/loja"],
        ["https://www.github.com/acme/loja/tree/main/docs?x=1", "acme/loja"],
        ["  acme/my.repo_1  ", "acme/my.repo_1"],
    ])("reads %s", (input, expected) => {
        expect(parseRepositoryLink(input)).toBe(expected);
    });

    it.each(["foo", "", "https://gitlab.com/acme/loja", "a/b/c", "acme/.."])(
        "refuses %s",
        (input) => {
            expect(parseRepositoryLink(input)).toBeNull();
        }
    );
});
