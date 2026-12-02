/**
 * Drives the fake stage executor on the emulator, so each state of a run can be produced
 * on purpose:
 *
 *   node scripts/fake-executor.mjs script <boardId> <slug> <outcome...>
 *   node scripts/fake-executor.mjs expire <boardId> <slug>
 *   node scripts/fake-executor.mjs due <boardId> <slug>
 *
 * `script` sets the outcomes the card's next runs report, in order (`success`,
 * `needs_input`, `needs_rework`, `failed` or `silent`). `expire` moves the deadline of the
 * card's live run into the past, so the next board read fails it on timeout. `due` brings
 * the scheduled retry of the card forward to now, so the next board read starts it instead
 * of waiting out the backoff.
 */
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readEmulatorTarget, refuseSeedReason } from "./emulatorTarget.mjs";

const OUTCOMES = ["success", "needs_input", "needs_rework", "failed", "silent"];
const COMMANDS = ["script", "expire", "due"];
const USAGE = [
    "Usage:",
    "  node scripts/fake-executor.mjs script <boardId> <slug> <outcome...>",
    "  node scripts/fake-executor.mjs expire <boardId> <slug>",
    "  node scripts/fake-executor.mjs due <boardId> <slug>",
    `Outcomes: ${OUTCOMES.join(", ")}`,
].join("\n");

const target = readEmulatorTarget();
const refusal = refuseSeedReason(target);

// Checked before initializeApp so a misconfigured run cannot reach a database at all.
if (refusal) {
    process.stderr.write(`${refusal}\n`);
    process.exit(1);
}

const [command, boardId, slug, ...outcomes] = process.argv.slice(2);
const unknown = outcomes.filter((outcome) => !OUTCOMES.includes(outcome));
if (!(boardId && slug && COMMANDS.includes(command)) || unknown.length > 0) {
    process.stderr.write(`${USAGE}\n`);
    process.exit(1);
}

initializeApp({ projectId: target.projectId });
const db = getFirestore();
const cardId = `${boardId}__${slug}`;

if (command === "script") {
    await db
        .collection("fakeExecutorScript")
        .doc(cardId)
        .set({ outcomes, claims: {} });
    process.stdout.write(
        `The next ${outcomes.length} runs of ${cardId} report: ${outcomes.join(", ") || "success"}.\n`
    );
} else if (command === "expire") {
    const card = await db.collection("card").doc(cardId).get();
    const runId = card.data()?.activeRunId;
    if (!runId) {
        process.stderr.write(`${cardId} has no live run.\n`);
        process.exit(1);
    }
    await db
        .collection("run")
        .doc(runId)
        .update({ deadlineAt: new Date(0) });
    process.stdout.write(
        `Run ${runId} of ${cardId} is past its deadline. Open the board to apply it.\n`
    );
} else {
    const cardRef = db.collection("card").doc(cardId);
    const runId = (await cardRef.get()).data()?.activeRunId;
    const runRef = runId ? db.collection("run").doc(runId) : null;
    const run = runRef ? (await runRef.get()).data() : undefined;
    if (!run || run.status !== "queued") {
        process.stderr.write(`${cardId} has no queued run.\n`);
        process.exit(1);
    }
    const now = new Date();
    await runRef.update({ notBefore: now });
    await cardRef.update({ "activeRun.notBefore": now });
    process.stdout.write(
        `Run ${runId} of ${cardId} can start now. Open the board to apply it.\n`
    );
}
