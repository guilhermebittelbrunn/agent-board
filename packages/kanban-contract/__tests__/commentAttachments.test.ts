import { describe, expect, it } from "vitest";
import {
    cardCommentCreateInputSchema,
    cardCommentEditSchema,
} from "../src/commentAttachments";

const picture = { path: "uploads/p1/a.png", name: "a.png" };

describe("cardCommentCreateInputSchema", () => {
    it.each([
        ["text only", { markdown: "oi" }],
        ["pictures only", { attachments: [picture] }],
        ["both", { markdown: "oi", attachments: [picture] }],
    ])("accepts %s", (_label, input) => {
        expect(cardCommentCreateInputSchema.safeParse(input).success).toBe(
            true
        );
    });

    it.each([
        ["nothing", {}],
        ["blank text", { markdown: "   " }],
        [
            "four pictures",
            { attachments: [picture, picture, picture, picture] },
        ],
    ])("refuses %s", (_label, input) => {
        expect(cardCommentCreateInputSchema.safeParse(input).success).toBe(
            false
        );
    });

    it("lets an edit carry an empty text for the route to judge", () => {
        expect(cardCommentEditSchema.parse({ markdown: " " })).toEqual({
            markdown: "",
        });
    });
});
