"use client";

import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import type { FailureAction } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { COMMON_ROUTES } from "../../../paths";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { CardFailure } from "./cardFailure";
import { linkedRunHref } from "./linkedRun";
import { useOpenRunLog } from "./useOpenRunLog";

export type FailureButton<Command extends string> = {
    command: Command;
    label: string;
    aria: string;
    disabled?: boolean;
};

type CardFailureNoticeProps<Command extends string> = {
    card: CardDTO;
    failure: CardFailure;
    buttons: FailureButton<Command>[];
    boardsDictionary: BoardsDictionary;
    onCommand: (command: Command) => void;
    className?: string;
};

type LinkAction = Exclude<FailureAction, "rerun" | "continue">;

const isLinkAction = (action: FailureAction | null): action is LinkAction =>
    action !== null && action !== "rerun" && action !== "continue";

function SuggestedLink({
    action,
    card,
    runId,
    boardsDictionary,
}: {
    action: LinkAction;
    card: CardDTO;
    runId: string;
    boardsDictionary: BoardsDictionary;
}) {
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale).boards;
    const actionsCopy = boardsDictionary.board.card.failureActions;
    const logHref = linkedRunHref(
        routes.card(card.boardId, card.slug).url,
        runId
    );
    const openRunLog = useOpenRunLog(card.slug, logHref);
    const link = {
        open_log: {
            href: logHref,
            label: actionsCopy.openLog,
            aria: actionsCopy.openLogAria,
        },
        open_runners: {
            href: routes.credentials(card.boardId).url,
            label: actionsCopy.openRunners,
            aria: actionsCopy.openRunnersAria,
        },
        open_scheduled_tasks: {
            href: routes.scheduledTasks(card.boardId).url,
            label: actionsCopy.openScheduledTasks,
            aria: actionsCopy.openScheduledTasksAria,
        },
        open_settings: {
            href: routes.stageSettings(card.boardId).url,
            label: actionsCopy.openSettings,
            aria: actionsCopy.openSettingsAria,
        },
    }[action];

    return (
        <Link
            aria-label={fillMessage(link.aria, { title: card.title })}
            className={buttonVariants({ size: "sm" })}
            draggable={false}
            href={link.href}
            onClick={action === "open_log" ? openRunLog : undefined}
        >
            {link.label}
        </Link>
    );
}

/** Why the card failed, with at most one highlighted way out, always the first one. */
export function CardFailureNotice<Command extends string>({
    card,
    failure,
    buttons,
    boardsDictionary,
    onCommand,
    className,
}: CardFailureNoticeProps<Command>) {
    const { suggested } = failure;
    const ordered = [...buttons].sort(
        (left, right) =>
            Number(right.command === suggested) -
            Number(left.command === suggested)
    );

    return (
        <div
            className={cn(
                "flex flex-col gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-left",
                className
            )}
        >
            <div className="flex flex-col gap-0.5">
                <p className="font-medium text-foreground text-xs leading-snug">
                    {failure.title}
                </p>
                {failure.body ? (
                    <p className="text-pretty text-muted-foreground text-xs leading-snug [overflow-wrap:anywhere]">
                        {failure.body}
                    </p>
                ) : null}
            </div>
            {buttons.length > 0 || isLinkAction(suggested) ? (
                <div
                    className="flex flex-wrap gap-1.5"
                    data-run-controls={card.id}
                >
                    {isLinkAction(suggested) ? (
                        <SuggestedLink
                            action={suggested}
                            boardsDictionary={boardsDictionary}
                            card={card}
                            runId={failure.runId}
                        />
                    ) : null}
                    {ordered.map((button) => (
                        <Button
                            aria-label={fillMessage(button.aria, {
                                title: card.title,
                            })}
                            disabled={button.disabled}
                            key={button.command}
                            onClick={() => onCommand(button.command)}
                            size="sm"
                            type="button"
                            variant={
                                button.command === suggested
                                    ? "default"
                                    : "outline"
                            }
                        >
                            {button.label}
                        </Button>
                    ))}
                </div>
            ) : null}
        </div>
    );
}
