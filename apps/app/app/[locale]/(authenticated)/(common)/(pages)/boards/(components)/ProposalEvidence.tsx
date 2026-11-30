import type { DiscoveryEvidenceDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type ProposalEvidenceProps = {
    evidence: DiscoveryEvidenceDTO;
    boardsDictionary: BoardsDictionary;
};

function hostAndPath(url: string): string {
    try {
        const parsed = new URL(url);
        return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
    } catch {
        return url;
    }
}

/**
 * One piece of evidence. The text is the agent's and is shown as plain text; web sources are
 * links the board never fetches, opened in a new tab without handing over the opener.
 */
export function ProposalEvidence({
    evidence,
    boardsDictionary,
}: ProposalEvidenceProps) {
    const copy = boardsDictionary.discoveries.proposal.evidence;

    return (
        <div className="flex min-w-0 flex-col gap-1 rounded-md bg-muted px-3 py-2.5 text-sm">
            <span className="text-muted-foreground text-xs">
                {copy[evidence.kind]}
            </span>
            <p className="text-pretty">{evidence.text}</p>
            {evidence.ref ? (
                <code
                    className="break-all font-mono text-muted-foreground text-xs"
                    translate="no"
                >
                    {evidence.ref}
                </code>
            ) : null}
            {evidence.sources.length > 0 ? (
                <details className="text-xs">
                    <summary className="w-fit cursor-pointer rounded-xs text-signal outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {evidence.sources.length === 1
                            ? copy.sourcesOne
                            : fillMessage(copy.sources, {
                                  count: evidence.sources.length,
                              })}
                    </summary>
                    <ul className="mt-1.5 flex flex-col gap-1">
                        {evidence.sources.map((source) => (
                            <li className="min-w-0" key={source}>
                                <a
                                    className="break-all text-signal underline-offset-4 hover:underline"
                                    href={source}
                                    rel="noopener noreferrer nofollow"
                                    target="_blank"
                                    translate="no"
                                >
                                    {hostAndPath(source)}
                                </a>
                            </li>
                        ))}
                    </ul>
                </details>
            ) : null}
        </div>
    );
}
