import { describe, expect, it } from "vitest";
import {
    PARTIAL_EMULATORS_MESSAGE,
    planEmulatorRun,
    resolveFirebaseConfigPath,
} from "../scripts/emulator-tests.mjs";

describe("planEmulatorRun", () => {
    it("reuses emulators that are already running", () => {
        expect(planEmulatorRun({ firestoreUp: true, storageUp: true })).toBe(
            "reuse"
        );
    });

    it("starts its own emulators when none is running", () => {
        expect(planEmulatorRun({ firestoreUp: false, storageUp: false })).toBe(
            "start"
        );
    });

    it.each([
        [{ firestoreUp: true, storageUp: false }],
        [{ firestoreUp: false, storageUp: true }],
    ])("refuses a half-running set %o", (state) => {
        expect(planEmulatorRun(state)).toBe("refuse");
    });

    it("tells the developer to restart the emulators", () => {
        expect(PARTIAL_EMULATORS_MESSAGE).toContain("pnpm emulators");
    });
});

const FIREBASE_JSON = /firebase\.json$/;

describe("resolveFirebaseConfigPath", () => {
    it("uses the generated config the environment names", () => {
        expect(
            resolveFirebaseConfigPath({
                TEST_STACK_FIREBASE_CONFIG: "/work/firebase.test-stack.json",
            })
        ).toBe("/work/firebase.test-stack.json");
    });

    it.each([[{}], [{ TEST_STACK_FIREBASE_CONFIG: "" }]])(
        "falls back to the repository firebase.json for %o",
        (env) => {
            expect(resolveFirebaseConfigPath(env)).toMatch(FIREBASE_JSON);
            expect(resolveFirebaseConfigPath(env)).not.toContain("test-stack");
        }
    );
});
