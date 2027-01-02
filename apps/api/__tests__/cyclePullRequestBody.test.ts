import { describe, expect, it, vi } from "vitest";

vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    fitPullRequestBody: (body: string, footer: string) => body + footer,
}));

const { cyclePullRequestBody } = await import(
    "@/(shared)/lib/pull-request/cycle-pull-request-body"
);

const PR_NUMBER = 7;

describe("the description of a cycle's pull request", () => {
    it("lists what was integrated and what stayed out", () => {
        const body = cyclePullRequestBody({
            integrated: [
                {
                    title: "Search",
                    url: "https://app/cards/search",
                    merges: [{ number: PR_NUMBER, sha: "abcdef0123" }],
                },
            ],
            left: [{ title: "Export", url: null, reason: "falhou" }],
            cycleUrl: "https://app/cycles/c1",
        });

        expect(body).toContain(
            "- **[Search](https://app/cards/search)**: #7 (`abcdef0`)"
        );
        expect(body).toContain("- **Export**: falhou");
        expect(body).toContain("Ciclo: https://app/cycles/c1");
    });

    it("keeps a title from mentioning anyone or closing an issue", () => {
        const body = cyclePullRequestBody({
            integrated: [],
            left: [{ title: "@octo closes #12", url: null, reason: "parada" }],
            cycleUrl: null,
        });

        expect(body).not.toContain("@octo");
        expect(body).not.toContain("#12");
    });
});
