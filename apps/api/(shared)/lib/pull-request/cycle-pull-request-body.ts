import { escapeMarkdownInline } from "@repo/kanban-contract";
import { fitPullRequestBody } from "./pull-request-open";

const SHORT_SHA = 7;
const MENTION_OR_REFERENCE = /[@#]/g;
const WORD_JOINER = "\u2060";

/** A card title is written by a person or an agent: it must not mention anyone or close an issue. */
const inert = (text: string): string =>
    escapeMarkdownInline(text).replace(
        MENTION_OR_REFERENCE,
        `$&${WORD_JOINER}`
    );

const titled = (title: string, url: string | null): string =>
    url === null ? `**${inert(title)}**` : `**[${inert(title)}](${url})**`;

export function cyclePullRequestBody(input: {
    integrated: readonly {
        title: string;
        url: string | null;
        merges: readonly { number: number; sha: string }[];
    }[];
    left: readonly { title: string; url: string | null; reason: string }[];
    cycleUrl: string | null;
}): string {
    const integrated = input.integrated.map(({ title, url, merges }) => {
        const refs = merges
            .map(
                (merge) =>
                    `#${merge.number} (\`${merge.sha.slice(0, SHORT_SHA)}\`)`
            )
            .join(", ");
        return `- ${titled(title, url)}: ${refs}`;
    });
    const left = input.left.map(
        ({ title, url, reason }) => `- ${titled(title, url)}: ${reason}`
    );
    const sections = [
        `## Tarefas integradas\n\n${integrated.join("\n")}`,
        ...(left.length > 0
            ? [`## Ficaram de fora\n\n${left.join("\n")}`]
            : []),
    ];
    const footer =
        input.cycleUrl === null ? "" : `\n\n---\n\nCiclo: ${input.cycleUrl}`;
    return fitPullRequestBody(sections.join("\n\n"), footer);
}
