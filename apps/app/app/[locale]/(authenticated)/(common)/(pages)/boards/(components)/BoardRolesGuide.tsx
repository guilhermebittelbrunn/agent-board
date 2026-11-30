import type { BoardRole, GithubRepoRole } from "@repo/kanban-contract";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

const GUIDE: { role: BoardRole; requires: GithubRepoRole }[] = [
    { role: "viewer", requires: "read" },
    { role: "operator", requires: "write" },
    { role: "maintainer", requires: "maintain" },
    { role: "owner", requires: "admin" },
];

type BoardRolesGuideProps = { boardsDictionary: BoardsDictionary };

export function BoardRolesGuide({ boardsDictionary }: BoardRolesGuideProps) {
    const guideCopy = boardsDictionary.members.guide;
    const [requiresBefore = "", requiresAfter = ""] =
        guideCopy.requires.split("{role}");

    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-base tracking-tight">
                {guideCopy.title}
            </h2>
            <ul className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 xl:grid-cols-4">
                {GUIDE.map(({ role, requires }) => (
                    <li
                        className="flex flex-col gap-1.5 bg-card px-4 py-3"
                        key={role}
                    >
                        <h3 className="font-semibold text-sm">
                            {boardsDictionary.roles[role]}
                        </h3>
                        <p className="text-pretty text-sm">{guideCopy[role]}</p>
                        <p className="mt-auto text-muted-foreground text-xs">
                            {requiresBefore}
                            <code className="font-mono" translate="no">
                                {requires}
                            </code>
                            {requiresAfter}
                        </p>
                    </li>
                ))}
            </ul>
        </section>
    );
}
