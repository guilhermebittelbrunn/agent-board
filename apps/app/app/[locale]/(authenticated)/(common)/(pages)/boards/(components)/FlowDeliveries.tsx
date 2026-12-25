"use client";

import {
    Alert,
    AlertDescription,
} from "@repo/design-system/components/ui/alert";
import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import { formatDeliveryNotesMarkdown } from "@repo/kanban-contract";
import type { BoardFlowMetricsDTO } from "@repo/sdk/src/types";
import { CopyIcon } from "lucide-react";
import Link from "next/link";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../paths";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type FlowDeliveriesProps = {
    boardId: string;
    metrics: BoardFlowMetricsDTO;
    boardsDictionary: BoardsDictionary;
    range: { from: string; to: string };
};

export const LINK_CLASS =
    "rounded-xs outline-none hover:underline hover:underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring";

export function FlowDeliveries({
    boardId,
    metrics,
    boardsDictionary,
    range,
}: FlowDeliveriesProps) {
    const copy = boardsDictionary.metrics.deliveries;
    const { successAlert, errorAlert } = useAlert();
    const formatDateTime = useFormatDisplayDateTime();
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const { deliveries } = metrics;
    const withoutPullRequest = (delivery: (typeof deliveries)[number]) =>
        delivery.doneBySync ? copy.doneBySync : copy.noPullRequest;

    const copyMarkdown = async () => {
        const markdown = formatDeliveryNotesMarkdown({
            heading: fillMessage(copy.markdownHeading, range),
            revertedLabel: copy.revertedNote,
            deliveries,
        });
        try {
            await navigator.clipboard.writeText(markdown);
            successAlert(copy.copied);
        } catch {
            errorAlert(copy.copyFailed);
        }
    };

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-base tracking-tight">
                    {copy.title}
                </h2>
                <Button
                    disabled={deliveries.length === 0}
                    onClick={copyMarkdown}
                    size="sm"
                    type="button"
                    variant="outline"
                >
                    <CopyIcon aria-hidden />
                    {copy.copy}
                </Button>
            </div>
            {metrics.deliveriesTruncated ? (
                <Alert>
                    <AlertDescription>
                        {fillMessage(copy.truncated, {
                            count: deliveries.length,
                        })}
                    </AlertDescription>
                </Alert>
            ) : null}
            {deliveries.length === 0 ? (
                <p className="text-muted-foreground text-sm">{copy.empty}</p>
            ) : (
                <ol className="divide-y rounded-lg border">
                    {deliveries.map((delivery) => (
                        <li
                            className="flex flex-col gap-1 px-4 py-3"
                            key={delivery.cardId}
                        >
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                    <Link
                                        className={`min-w-0 break-words font-medium text-sm ${LINK_CLASS}`}
                                        href={
                                            routes.boards.card(
                                                boardId,
                                                delivery.slug
                                            ).url
                                        }
                                    >
                                        {delivery.title}
                                    </Link>
                                    {delivery.reverted ? (
                                        <Badge variant="warning">
                                            {copy.reverted}
                                        </Badge>
                                    ) : null}
                                </div>
                                <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                                    {fillMessage(copy.deliveredAt, {
                                        when: formatDateTime(
                                            delivery.deliveredAt
                                        ),
                                    })}
                                </span>
                            </div>
                            <p className="text-muted-foreground text-xs">
                                {delivery.pullRequest ? (
                                    <a
                                        aria-label={fillMessage(
                                            copy.pullRequestAria,
                                            {
                                                number: delivery.pullRequest
                                                    .number,
                                            }
                                        )}
                                        className={LINK_CLASS}
                                        href={delivery.pullRequest.url}
                                        rel="noreferrer"
                                        target="_blank"
                                    >
                                        {fillMessage(copy.pullRequest, {
                                            number: delivery.pullRequest.number,
                                        })}
                                    </a>
                                ) : (
                                    withoutPullRequest(delivery)
                                )}
                            </p>
                            <p
                                className={
                                    delivery.observation
                                        ? "break-words text-sm"
                                        : "text-muted-foreground text-sm"
                                }
                            >
                                {delivery.observation ?? copy.noObservation}
                            </p>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}
