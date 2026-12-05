import {
    type DiscoveryCounts,
    type DiscoverySource,
    isDiscoveryLive,
    type ProposalEffort,
    type ProposalValue,
} from "@repo/kanban-contract";
import type { DiscoveryDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type DiscoveriesCopy = BoardsDictionary["discoveries"];

const capitalize = (text: string): string =>
    text.charAt(0).toUpperCase() + text.slice(1);

/** "código, backlog e web": the last item joins with "e", the others with commas. */
export function joinWithAnd(
    items: string[],
    copy: Pick<DiscoveriesCopy["detail"], "listSeparator" | "listAnd">
): string {
    if (items.length <= 1) {
        return items.join("");
    }
    return `${items.slice(0, -1).join(copy.listSeparator)}${copy.listAnd}${items.at(-1)}`;
}

export function sourcesLine(
    sources: DiscoverySource[],
    copy: DiscoveriesCopy
): string {
    return capitalize(
        joinWithAnd(
            sources.map((source) => copy.sourcesInline[source]),
            copy.detail
        )
    );
}

export const focusLine = (
    focus: DiscoveryDTO["focus"],
    copy: DiscoveriesCopy
): string => fillMessage(copy.detail.focus, { focus: copy.focusInline[focus] });

/** "5 propostas · 2 aceitas · 1 descartada": a part with nothing in it is left out. */
export function countsLine(
    counts: DiscoveryCounts,
    copy: DiscoveriesCopy
): string {
    const parts = copy.history.counts;
    const part = (count: number, many: string, one: string) =>
        count === 1 ? one : fillMessage(many, { count });
    return [
        part(counts.proposals, parts.proposals, parts.proposalsOne),
        ...(counts.accepted > 0
            ? [part(counts.accepted, parts.accepted, parts.acceptedOne)]
            : []),
        ...(counts.discarded > 0
            ? [part(counts.discarded, parts.discarded, parts.discardedOne)]
            : []),
    ].join(copy.history.separator);
}

export function valueEffortLine(
    value: ProposalValue,
    effort: ProposalEffort,
    copy: DiscoveriesCopy["proposal"]
): string {
    return [
        fillMessage(copy.value, { value: copy.values[value] }),
        fillMessage(copy.effort, { effort: copy.efforts[effort] }),
    ].join(copy.valueEffortSeparator);
}

export function discoveryStatusText(
    discovery: Pick<DiscoveryDTO, "status" | "counts">,
    copy: DiscoveriesCopy
): string {
    if (isDiscoveryLive(discovery.status)) {
        return copy.status.running;
    }
    if (discovery.counts.pending > 0) {
        return fillMessage(copy.status.pending, {
            count: discovery.counts.pending,
        });
    }
    return discovery.status === "failed"
        ? copy.status.failed
        : copy.status.done;
}
