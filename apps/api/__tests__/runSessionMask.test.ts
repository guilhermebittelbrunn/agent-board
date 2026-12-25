/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/infra/database", () => ({ default: {} }));

import { describe, expect, it } from "vitest";
import { maskEvent } from "@/(shared)/repositories/run-session.repository";

const AT = "2026-12-20T10:00:00.000Z";
const token = `gh${"p"}_${"A1".repeat(18)}`;

describe("maskEvent", () => {
    it("masks a token in the detail and in every rule of a denial", () => {
        const masked = maskEvent({
            seq: 1,
            at: AT,
            kind: "denial",
            name: "Bash",
            detail: `curl -H "Authorization: Bearer ${token}"`,
            subagent: false,
            blockedBy: null,
            rules: [`Bash(echo ${token})`],
        });

        expect(JSON.stringify(masked)).not.toContain(token);
        expect(masked).toMatchObject({ rules: ["Bash(echo ***)"] });
    });

    it("still masks tool and text events", () => {
        expect(
            maskEvent({ seq: 1, at: AT, kind: "text", text: token })
        ).toMatchObject({ text: "***" });
        expect(
            maskEvent({
                seq: 2,
                at: AT,
                kind: "tool",
                name: "Bash",
                detail: token,
                subagent: false,
            })
        ).toMatchObject({ detail: "***" });
    });
});
