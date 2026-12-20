/** biome-ignore-all lint/style/noMagicNumbers: elapsed times are the fixtures of these cases; naming each one would hide what the case proves. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import { describe, expect, it } from "vitest";
import { liveActivityAgo } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardLiveActivity";

const copy =
    globalTranslations["pt-br"].apps.app.pages.common.boards.board.card
        .liveActivity;
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const NOW = Date.parse("2026-12-19T15:00:00.000Z");

const ago = (elapsedMs: number) => liveActivityAgo(NOW - elapsedMs, NOW, copy);

describe("liveActivityAgo", () => {
    it("says now under a minute, and for an instant in the future", () => {
        expect(ago(0)).toBe("agora");
        expect(ago(-5 * MINUTE)).toBe("agora");
        expect(ago(59 * SECOND)).toBe("agora");
    });

    it("counts minutes up to 59 and hours after", () => {
        expect(ago(MINUTE)).toBe("há 1 min");
        expect(ago(59 * MINUTE)).toBe("há 59 min");
        expect(ago(HOUR)).toBe("há 1 h");
        expect(ago(5 * HOUR + 30 * MINUTE)).toBe("há 5 h");
    });
});
