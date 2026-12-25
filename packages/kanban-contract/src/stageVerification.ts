import { z } from "zod";
import type { StageVerify } from "./boardConfig";

export const STAGE_VERIFICATION_OUTPUT_MAX = 8000;
/** The failure that reaches this count closes the stage. */
export const STAGE_VERIFICATION_MAX_FAILURES = 2;
export const STAGE_VERIFICATION_STATUSES = [
    "passed",
    "failed",
    "timed_out",
] as const;
/** Why a run that has a `verify` is, or is not, measured; decided when a runner claims it. */
export const STAGE_VERIFY_GATES = ["on", "sandbox", "runner_outdated"] as const;
export type StageVerifyGate = (typeof STAGE_VERIFY_GATES)[number];

export const stageVerificationSchema = z.object({
    status: z.enum(STAGE_VERIFICATION_STATUSES),
    exitCode: z.number().int().nullable(),
    durationMs: z.number().int().min(0),
    failures: z.number().int().min(0).max(STAGE_VERIFICATION_MAX_FAILURES),
    output: z.string().max(STAGE_VERIFICATION_OUTPUT_MAX),
});
export type StageVerification = z.infer<typeof stageVerificationSchema>;

export const stageVerificationReportSchema = z.discriminatedUnion("measured", [
    stageVerificationSchema.extend({
        measured: z.literal(true),
        command: z.string(),
    }),
    z.object({
        measured: z.literal(false),
        command: z.string(),
        reason: z.enum(["no_runner", "sandbox", "runner_outdated"]),
    }),
]);
export type StageVerificationReport = z.infer<
    typeof stageVerificationReportSchema
>;

export type VerificationVerdict = "none" | "accept" | "pending" | "exhausted";

/** What a `success` of the run is worth, given what the runner has measured so far. */
export function verificationVerdict(run: {
    verify: StageVerify | null;
    verifyGate: StageVerifyGate | null;
    verification: StageVerification | null;
}): VerificationVerdict {
    if (run.verify === null || run.verifyGate !== "on") {
        return "none";
    }
    if (run.verification?.status === "passed") {
        return "accept";
    }
    return (run.verification?.failures ?? 0) >= STAGE_VERIFICATION_MAX_FAILURES
        ? "exhausted"
        : "pending";
}
