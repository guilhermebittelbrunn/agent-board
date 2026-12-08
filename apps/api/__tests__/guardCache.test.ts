import { describe, expect, it } from "vitest";
import { createTtlCache } from "@/(shared)/lib/guard-cache";

const TTL_MS = 1000;
const LIMIT = 2;
const MANY = 500;

describe("createTtlCache", () => {
    it("drops the entry written longest ago past maxEntries", () => {
        const cache = createTtlCache<string>(TTL_MS, () => 0, LIMIT);

        cache.set("a", "first");
        cache.set("b", "second");
        cache.set("c", "third");

        expect(cache.get("a")).toBeUndefined();
        expect(cache.get("b")).toBe("second");
        expect(cache.get("c")).toBe("third");
    });

    it("renews a key that is written again", () => {
        const cache = createTtlCache<string>(TTL_MS, () => 0, LIMIT);

        cache.set("a", "first");
        cache.set("b", "second");
        cache.set("a", "again");
        cache.set("c", "third");

        expect(cache.get("a")).toBe("again");
        expect(cache.get("b")).toBeUndefined();
    });

    it("keeps every entry without a limit", () => {
        const cache = createTtlCache<number>(TTL_MS, () => 0);

        for (let index = 0; index < MANY; index++) {
            cache.set(String(index), index);
        }

        expect(cache.get("0")).toBe(0);
        expect(cache.get(String(MANY - 1))).toBe(MANY - 1);
    });

    it("expires an entry after the ttl", () => {
        let now = 0;
        const cache = createTtlCache<string>(TTL_MS, () => now);

        cache.set("a", "first");
        now = TTL_MS;

        expect(cache.get("a")).toBeUndefined();
    });
});
