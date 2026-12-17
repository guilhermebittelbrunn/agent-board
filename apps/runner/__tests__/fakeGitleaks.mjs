/**
 * Stands in for Gitleaks in the hook tests: it finds the marker with git itself, so it sees what the
 * real tool would through the same GIT_INDEX_FILE and the same revision range, and writes a report
 * in Gitleaks' format.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const MARKER = "LEAKMARKER";
const args = process.argv.slice(2);
const reportPath = args[args.indexOf("--report-path") + 1];
const LOG_OPTS = "--log-opts=";
const HUNK_START = /\+(\d+)/;

function git(...gitArgs) {
    try {
        return execFileSync("git", gitArgs, { encoding: "utf8" });
    } catch (error) {
        return error.stdout ?? "";
    }
}

function stagedHits() {
    return git("grep", "--cached", "-n", MARKER)
        .split("\n")
        .filter(Boolean)
        .map((row) => {
            const [file, line] = row.split(":");
            return { File: file, StartLine: Number(line), Commit: "" };
        });
}

function loggedHits(range) {
    const log = git(
        "log",
        "-p",
        "-U0",
        "--format=commit %H",
        ...range.split(" ")
    );
    const hits = [];
    let commit = "";
    let file = "";
    let line = 0;
    for (const row of log.split("\n")) {
        if (row.startsWith("commit ")) {
            commit = row.slice("commit ".length);
        } else if (row.startsWith("+++ b/")) {
            file = row.slice("+++ b/".length);
        } else if (row.startsWith("@@")) {
            line = Number(HUNK_START.exec(row)[1]) - 1;
        } else if (row.startsWith("+")) {
            line += 1;
            if (row.includes(MARKER)) {
                hits.push({ File: file, StartLine: line, Commit: commit });
            }
        }
    }
    return hits;
}

const logOpts = args.find((arg) => arg.startsWith(LOG_OPTS));
const hits = logOpts
    ? loggedHits(logOpts.slice(LOG_OPTS.length))
    : stagedHits();
writeFileSync(
    reportPath,
    JSON.stringify(
        hits.map((hit) => ({
            RuleID: "fake-rule",
            Secret: "REDACTED",
            Match: "REDACTED",
            Fingerprint: `${hit.File}:fake-rule:${hit.StartLine}`,
            ...hit,
        }))
    )
);
process.exit(hits.length > 0 ? 1 : 0);
