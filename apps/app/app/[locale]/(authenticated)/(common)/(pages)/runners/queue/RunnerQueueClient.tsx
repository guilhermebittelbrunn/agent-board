"use client";

import { getDictionary } from "@repo/internationalization/client";
import type { RunnerQueueItemDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useState } from "react";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";
import { Container } from "@/shared/components/ui/Container";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { useListRunnerQueue } from "@/shared/hooks/useListRunnerQueue";
import { useListRunners } from "@/shared/hooks/useListRunners";
import { useFormatDisplayTime } from "@/shared/lib/formatDisplayDateTime";
import {
    RunnerQueueRow,
    type RunnerQueueRowCopy,
} from "./(components)/RunnerQueueRow";
import { useReorderRunnerQueue } from "./(hooks)/useReorderRunnerQueue";

function fill(template: string, values: Record<string, string | number>) {
    return Object.entries(values).reduce(
        (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
        template
    );
}

function moved<T>(list: T[], from: number, to: number): T[] {
    const next = [...list];
    const [item] = next.splice(from, 1);
    if (item !== undefined) {
        next.splice(to, 0, item);
    }
    return next;
}

export function RunnerQueueClient() {
    const { dictionary, locale } = getDictionary();
    const queueCopy = dictionary.apps.app.pages.runnerQueue;
    const routes = COMMON_ROUTES(dictionary, locale).boards;
    const formatTime = useFormatDisplayTime();
    const { data: queue, isLoading, error } = useListRunnerQueue();
    const { data: runners } = useListRunners({ poll: false });
    const reorder = useReorderRunnerQueue();
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [announcement, setAnnouncement] = useState("");

    const waiting = queue?.waiting ?? [];
    const held = queue?.held ?? [];

    const rowCopy = (item: RunnerQueueItemDTO): RunnerQueueRowCopy => {
        const name =
            item.kind === "card"
                ? item.slug
                : queueCopy.kind[item.kind === "audit" ? "audit" : "discovery"];
        const href =
            item.kind === "card"
                ? routes.card(item.boardId, item.slug).url
                : routes.detail(item.boardId).url;
        const time = item.resumesAt ? formatTime(item.resumesAt) : "";
        return {
            name,
            stage: item.stageKey,
            boardBadge: item.boardName
                ? fill(dictionary.apps.app.shared.runners.boardBadge, {
                      name: item.boardName,
                  })
                : null,
            status: fill(queueCopy.status[item.status], { time }),
            pinned: item.pinnedRunnerName
                ? fill(queueCopy.pinned, { name: item.pinnedRunnerName })
                : null,
            needsKind:
                item.kind !== "card" &&
                !runners.some(
                    (runner) =>
                        runner.online && runner.kinds.includes(item.kind)
                ),
            needsKindText: queueCopy.needsKind,
            openLabel: queueCopy.open,
            href,
        };
    };

    const moveTo = (from: number, to: number) => {
        const item = waiting[from];
        if (!item || from === to || reorder.isPending) {
            return;
        }
        reorder.mutate(moved(waiting, from, to).map((entry) => entry.runId));
        setAnnouncement(
            fill(queueCopy.moved, {
                name: rowCopy(item).name,
                position: to + 1,
                total: waiting.length,
            })
        );
    };

    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;

    return (
        <>
            <Header
                breadcrumbs={[
                    { label: routes.list.label, href: routes.list.url },
                ]}
                page={queueCopy.title}
            />
            <Container
                header={
                    <PageHeader
                        description={queueCopy.description}
                        title={queueCopy.title}
                    />
                }
                loadError={
                    loadError ??
                    (queue || isLoading ? null : queueCopy.loadError)
                }
                loading={isLoading}
            >
                <div className="flex w-full flex-col gap-6">
                    {waiting.length === 0 ? (
                        <EmptyState
                            description={queueCopy.empty.description}
                            title={queueCopy.empty.title}
                        />
                    ) : (
                        <ol
                            aria-label={queueCopy.listLabel}
                            className="flex flex-col gap-2"
                        >
                            {waiting.map((item, index) => {
                                const copy = rowCopy(item);
                                const { name } = copy;
                                return (
                                    <RunnerQueueRow
                                        copy={copy}
                                        item={item}
                                        key={item.runId}
                                        ordering={{
                                            position: index + 1,
                                            isFirst: index === 0,
                                            isLast:
                                                index === waiting.length - 1,
                                            disabled: reorder.isPending,
                                            moveUpLabel: fill(
                                                queueCopy.moveUp,
                                                { name }
                                            ),
                                            moveDownLabel: fill(
                                                queueCopy.moveDown,
                                                { name }
                                            ),
                                            isDragging:
                                                draggingId === item.runId,
                                            onMoveUp: () =>
                                                moveTo(index, index - 1),
                                            onMoveDown: () =>
                                                moveTo(index, index + 1),
                                            onDragStart: (event) => {
                                                event.dataTransfer.effectAllowed =
                                                    "move";
                                                setDraggingId(item.runId);
                                            },
                                            onDragOver: (event) => {
                                                if (draggingId) {
                                                    event.preventDefault();
                                                }
                                            },
                                            onDrop: (event) => {
                                                event.preventDefault();
                                                const from = waiting.findIndex(
                                                    (entry) =>
                                                        entry.runId ===
                                                        draggingId
                                                );
                                                setDraggingId(null);
                                                if (from >= 0) {
                                                    moveTo(from, index);
                                                }
                                            },
                                            onDragEnd: () =>
                                                setDraggingId(null),
                                        }}
                                    />
                                );
                            })}
                        </ol>
                    )}
                    {held.length > 0 ? (
                        <section className="flex flex-col gap-3">
                            <div className="flex flex-col gap-1">
                                <h2 className="font-semibold text-base">
                                    {queueCopy.held.title}
                                </h2>
                                <p className="text-muted-foreground text-sm">
                                    {queueCopy.held.description}
                                </p>
                            </div>
                            <ul className="flex flex-col gap-2">
                                {held.map((item) => (
                                    <RunnerQueueRow
                                        copy={rowCopy(item)}
                                        item={item}
                                        key={item.runId}
                                    />
                                ))}
                            </ul>
                        </section>
                    ) : null}
                    <p aria-live="polite" className="sr-only">
                        {announcement}
                    </p>
                </div>
            </Container>
        </>
    );
}
