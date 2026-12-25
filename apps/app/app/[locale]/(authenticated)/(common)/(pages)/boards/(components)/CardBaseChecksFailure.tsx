"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import {
    type BaseCheckFailure,
    canTriggerStages,
    isDeliveryReverted,
} from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardPullRequestDTO,
} from "@repo/sdk/src/types";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { COMMON_ROUTES } from "../../../paths";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { NewSpecDialog } from "./NewSpecDialog";
import { RevertDeliveryButton } from "./RevertDeliveryButton";

type CardBaseChecksFailureProps = {
    board: BoardViewDTO;
    card: CardDTO;
    pullRequest: CardPullRequestDTO;
    boardsDictionary: BoardsDictionary;
};

/** The base branch broke after this card merged; offers a fix draft prefilled with the failed check. */
export function CardBaseChecksFailure(props: CardBaseChecksFailureProps) {
    return props.pullRequest.baseCheckFailure ? (
        <BaseChecksFailureContent
            {...props}
            failure={props.pullRequest.baseCheckFailure}
        />
    ) : null;
}

function BaseChecksFailureContent({
    board,
    card,
    pullRequest,
    boardsDictionary,
    failure,
}: CardBaseChecksFailureProps & { failure: BaseCheckFailure }) {
    const { dictionary, locale } = getDictionary();
    const router = useRouter();
    const [dialogOpen, setDialogOpen] = useState(false);
    const copy = boardsDictionary.cardDetail.pullRequest.baseChecks;
    const reverted = isDeliveryReverted(card);
    const canOpenFix =
        !reverted &&
        canTriggerStages(board.access.effectiveRole) &&
        board.executor !== null;
    const fixDraftText = fillMessage(copy.fixDraftText, {
        base: pullRequest.baseRef,
        cardTitle: card.title,
        cardSlug: card.slug,
        prNumber: pullRequest.number,
        checkName: failure.name,
        checkUrl: failure.url,
    });

    return (
        <section
            className="flex flex-col gap-2"
            data-testid="card-base-checks-failure"
        >
            <div className="flex items-center gap-2">
                <h3 className="font-medium text-sm">{copy.title}</h3>
                <Badge variant={reverted ? "warning" : "destructive"}>
                    {reverted
                        ? boardsDictionary.board.card.reverted
                        : boardsDictionary.board.card.baseChecksFailed}
                </Badge>
            </div>
            <p className="text-pretty text-sm">
                {fillMessage(copy.failed, { base: pullRequest.baseRef })}
            </p>
            <a
                className="w-fit text-sm underline underline-offset-2"
                href={failure.url}
                rel="noreferrer"
                target="_blank"
            >
                {fillMessage(copy.checkLink, { name: failure.name })}
            </a>
            <div className="flex flex-wrap items-center gap-2 empty:hidden">
                {canOpenFix ? (
                    <Button
                        onClick={() => setDialogOpen(true)}
                        size="sm"
                        type="button"
                        variant="outline"
                    >
                        {copy.openFix}
                    </Button>
                ) : null}
                <RevertDeliveryButton
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
            </div>
            {canOpenFix ? (
                <NewSpecDialog
                    board={board}
                    boardsDictionary={boardsDictionary}
                    initialText={fixDraftText}
                    onCreated={(slug) => {
                        setDialogOpen(false);
                        router.push(
                            COMMON_ROUTES(dictionary, locale).boards.card(
                                board.id,
                                slug
                            ).url
                        );
                    }}
                    onOpenChange={setDialogOpen}
                    open={dialogOpen}
                    originSlug={card.slug}
                />
            ) : null}
        </section>
    );
}
