import { globalTranslations } from "@repo/internationalization/translations/global";
import { describe, expect, it } from "vitest";
import { boardAncestors } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/boardAncestors";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";

const routes = COMMON_ROUTES(globalTranslations["pt-br"], "pt-br").boards;

describe("boardAncestors", () => {
    it("goes from the boards list to the board", () => {
        expect(boardAncestors(routes, "b1", "sample-app")).toEqual([
            { label: routes.list.label, href: routes.list.url },
            { label: "sample-app", href: routes.detail("b1").url },
        ]);
    });

    it("adds the section a page sits under", () => {
        expect(
            boardAncestors(routes, "b1", "sample-app", "cycles").at(-1)
        ).toEqual({
            label: routes.cycles("b1").label,
            href: routes.cycles("b1").url,
        });
    });

    it("names the board generically while its name is unknown", () => {
        expect(boardAncestors(routes, "b1", undefined)[1]?.label).toBe(
            routes.detail("b1").label
        );
    });
});
