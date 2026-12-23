/** biome-ignore-all lint/style/noMagicNumbers: durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import { describe, expect, it } from "vitest";
import { formatEstimate } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/stageEstimateText";

const MIN = 60_000;
const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const text = (medianMs: number | null, p80Ms: number | null) =>
    formatEstimate({ medianMs, p80Ms }, boardsDictionary);

describe("formatEstimate", () => {
    it("writes a range below an hour with numbers only on the ends", () => {
        expect(text(30 * MIN, 42 * MIN)).toBe("costuma levar 30–42 min");
    });

    it("gives each end its unit once one of them reaches an hour", () => {
        expect(text(50 * MIN, 70 * MIN)).toBe(
            "costuma levar 50 min a 1 h 10 min"
        );
        expect(text(50 * MIN, 120 * MIN)).toBe("costuma levar 50 min a 2 h");
    });

    it("rounds to minutes with a floor of one", () => {
        expect(text(20_000, 40_000)).toBe("costuma levar cerca de 1 min");
        expect(text(100_000, 110_000)).toBe("costuma levar cerca de 2 min");
    });

    it("collapses equal ends into one value, in hours when it takes more than one", () => {
        expect(text(65 * MIN, 65 * MIN)).toBe(
            "costuma levar cerca de 1 h 5 min"
        );
    });

    it("is null without a range", () => {
        expect(text(null, null)).toBeNull();
    });
});
