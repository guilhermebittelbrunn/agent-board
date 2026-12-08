import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import { isKitOutdated, KIT_VERSION } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { TriangleAlertIcon } from "lucide-react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardKitVersionNoticeProps = {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
};

export function BoardKitVersionNotice({
    board,
    boardsDictionary,
}: BoardKitVersionNoticeProps) {
    if (!isKitOutdated(board.kitVersion)) {
        return null;
    }
    const kitCopy = boardsDictionary.settings.kit;
    const ref = board.repository.defaultBranch;

    return (
        <Alert>
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>{kitCopy.title}</AlertTitle>
            <AlertDescription className="flex w-full flex-col gap-2 text-foreground">
                <p>
                    {board.kitVersion === null
                        ? fillMessage(kitCopy.missing, {
                              ref,
                              current: KIT_VERSION,
                          })
                        : fillMessage(kitCopy.outdated, {
                              found: board.kitVersion,
                              current: KIT_VERSION,
                          })}
                </p>
                <code
                    className="min-w-0 break-all rounded-sm bg-muted px-2 py-1 font-mono text-[13px]"
                    translate="no"
                >
                    {fillMessage(kitCopy.command, {
                        name: board.repository.name,
                    })}
                </code>
                <p>{fillMessage(kitCopy.next, { ref })}</p>
            </AlertDescription>
        </Alert>
    );
}
