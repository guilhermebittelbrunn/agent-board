import type { UserDTO } from "@repo/sdk/src/types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { guardCache } from "@/(shared)/lib/guard-cache";

const { fakeDb, rows } = vi.hoisted(() => {
    const store = new Map<string, Record<string, unknown>>();
    let nextId = 0;

    return {
        rows: store,
        fakeDb: {
            collection: () => ({
                add: (data: Record<string, unknown>) => {
                    nextId += 1;
                    const id = `generated-${nextId}`;
                    store.set(id, data);
                    return Promise.resolve({ id });
                },
                doc: (id: string) => ({
                    update: (data: Record<string, unknown>) => {
                        store.set(id, { ...store.get(id), ...data });
                        return Promise.resolve();
                    },
                }),
            }),
        },
    };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fakeDb }));

const { userRepository } = await import(
    "@/(shared)/repositories/user.repository"
);

const profile = (id: string): UserDTO =>
    ({
        id,
        reference_id: `uid-${id}`,
        github: { id: "1", login: "octo", name: null, avatarUrl: null },
    }) as unknown as UserDTO;

beforeEach(() => {
    rows.clear();
});

describe("userRepository keeps the session guard cache honest", () => {
    it("drops the cached profile of the user it updates, keeping the others", async () => {
        guardCache.profile.set("uid-p1", profile("p1"));
        guardCache.profile.set("uid-p2", profile("p2"));

        await userRepository.update({ id: "p1", name: "Renamed" } as never);

        expect(guardCache.profile.get("uid-p1")).toBeUndefined();
        expect(guardCache.profile.get("uid-p2")).toEqual(profile("p2"));
        expect(rows.get("p1")).toMatchObject({ name: "Renamed" });
    });

    it("drops a cached profile that carries the id of the profile it creates", async () => {
        guardCache.profile.set("uid-stale", profile("generated-1"));
        guardCache.profile.set("uid-other", profile("p2"));

        const created = await userRepository.create({
            reference_id: "uid-new",
        } as never);

        expect(created.id).toBe("generated-1");
        expect(guardCache.profile.get("uid-stale")).toBeUndefined();
        expect(guardCache.profile.get("uid-other")).toEqual(profile("p2"));
    });
});
