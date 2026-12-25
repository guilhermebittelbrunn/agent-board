import type { CardEventAuthor } from "./cardEvent";
import type { FlowMetricsDelivery } from "./flowMetrics";
import type { RunTrigger } from "./run";

export const MAX_DELIVERY_OBSERVATION = 500;

/** Runs of the pull request stage that answer the pull request, not the stage command itself. */
export const PULL_REQUEST_COMMAND_TRIGGERS: ReadonlySet<RunTrigger> = new Set([
    "pr_comment",
    "pr_conflict",
    "pr_checks",
    "discard",
]);

export type DeliveryObservationEvent = {
    author: CardEventAuthor;
    markdown?: string | null;
    runId: string | null;
    createdAt: string;
};

const LINE_BREAK = /\r?\n/;
const WARNING_MARK = "⚠";

/**
 * The business paragraphs of the observation: no rule, no headings and no warnings (those are for
 * whoever deploys; a wrapped warning runs until the blank line), flattened to one line and cut at
 * a word boundary.
 */
export function deliveryObservationText(markdown: string): string | null {
    const kept: string[] = [];
    let inWarning = false;
    for (const raw of markdown.split(LINE_BREAK)) {
        const line = raw.trim();
        if (line === "") {
            inWarning = false;
            continue;
        }
        if (line.startsWith(WARNING_MARK)) {
            inWarning = true;
        }
        if (!(inWarning || line === "---" || line.startsWith("#"))) {
            kept.push(line);
        }
    }
    const text = kept.join(" ");
    if (text === "") {
        return null;
    }
    if (text.length <= MAX_DELIVERY_OBSERVATION) {
        return text;
    }
    const head = text.slice(0, MAX_DELIVERY_OBSERVATION);
    const lastSpace = head.lastIndexOf(" ");
    return `${(lastSpace > 0 ? head.slice(0, lastSpace) : head).trimEnd()}…`;
}

/** The latest agent update of a run that is not a pull request command; `null` when none or it is empty after cleaning. */
export function pickDeliveryObservation(
    events: readonly DeliveryObservationEvent[],
    runTriggers: ReadonlyMap<string, RunTrigger>
): string | null {
    const latest = events
        .filter((event) => {
            const trigger =
                event.runId === null ? undefined : runTriggers.get(event.runId);
            return (
                event.author.kind === "agent" &&
                typeof event.markdown === "string" &&
                trigger !== undefined &&
                !PULL_REQUEST_COMMAND_TRIGGERS.has(trigger)
            );
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return latest?.markdown ? deliveryObservationText(latest.markdown) : null;
}

const NEWLINES = /\s*[\r\n]+\s*/g;
const MARKDOWN_SPECIALS = /[\\`*_[\]<>]/g;

export function escapeMarkdownInline(text: string): string {
    return text.replace(NEWLINES, " ").replace(MARKDOWN_SPECIALS, "\\$&");
}

export function formatDeliveryNotesMarkdown(input: {
    heading: string;
    revertedLabel: string;
    deliveries: readonly Pick<
        FlowMetricsDelivery,
        "title" | "pullRequest" | "observation" | "reverted"
    >[];
}): string {
    const lines = input.deliveries.map(
        ({ title, pullRequest, observation, reverted }) => {
            const pr = pullRequest
                ? ` ([#${pullRequest.number}](${pullRequest.url}))`
                : "";
            const note = observation
                ? `: ${observation.replace(NEWLINES, " ")}`
                : "";
            const mark = reverted ? ` ${input.revertedLabel}` : "";
            return `- **${escapeMarkdownInline(title)}**${mark}${pr}${note}`;
        }
    );
    return [`## ${input.heading}`, "", ...lines].join("\n");
}
