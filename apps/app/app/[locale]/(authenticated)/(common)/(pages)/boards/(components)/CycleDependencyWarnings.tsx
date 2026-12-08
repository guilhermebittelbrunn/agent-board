import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import type { CycleDependencyWarning } from "@repo/kanban-contract";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type CycleDependencyWarningsProps = {
    warnings: CycleDependencyWarning[];
    titleOf: (slug: string) => string;
    boardsDictionary: BoardsDictionary;
};

/** Warns that a chosen spec depends on one the base branch does not have; it never blocks the cycle. */
export function CycleDependencyWarnings({
    warnings,
    titleOf,
    boardsDictionary,
}: CycleDependencyWarningsProps) {
    if (warnings.length === 0) {
        return null;
    }
    const copy = boardsDictionary.cycles.new.dependencies;

    return (
        <Alert data-cycle-dependency-warning>
            <AlertTitle>{copy.title}</AlertTitle>
            <AlertDescription>
                <ul className="flex flex-col gap-1">
                    {warnings.map((warning) => (
                        <li key={`${warning.slug}-${warning.dependency}`}>
                            {fillMessage(copy[warning.reason], {
                                spec: titleOf(warning.slug),
                                dependency: titleOf(warning.dependency),
                            })}
                        </li>
                    ))}
                </ul>
            </AlertDescription>
        </Alert>
    );
}
