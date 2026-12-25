import { describe, expect, it } from "vitest";
import {
    type StageVerification,
    verificationVerdict,
} from "../src/stageVerification";

const verify = { command: "pnpm test", timeoutMinutes: 10 };
const failedOnce: StageVerification = {
    status: "failed",
    exitCode: 1,
    durationMs: 10,
    failures: 1,
    output: "",
};
const gated = { verify, verifyGate: "on", verification: null } as const;

describe("verificationVerdict", () => {
    it("asks nothing of a run without a verification or one the runner does not measure", () => {
        expect(verificationVerdict({ ...gated, verify: null })).toBe("none");
        expect(verificationVerdict({ ...gated, verifyGate: null })).toBe(
            "none"
        );
        expect(verificationVerdict({ ...gated, verifyGate: "sandbox" })).toBe(
            "none"
        );
        expect(
            verificationVerdict({ ...gated, verifyGate: "runner_outdated" })
        ).toBe("none");
    });

    it("accepts a measured pass, even after a failure", () => {
        expect(
            verificationVerdict({
                ...gated,
                verification: { ...failedOnce, status: "passed" },
            })
        ).toBe("accept");
    });

    it("waits while there is no measurement or one failure left to use", () => {
        expect(verificationVerdict(gated)).toBe("pending");
        expect(
            verificationVerdict({ ...gated, verification: failedOnce })
        ).toBe("pending");
    });

    it("gives up at the second failure", () => {
        expect(
            verificationVerdict({
                ...gated,
                verification: { ...failedOnce, failures: 2 },
            })
        ).toBe("exhausted");
    });
});
