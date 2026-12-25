"use client";

import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { canTriggerStages } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CycleDecisionDTO,
    CycleDetailDTO,
    CycleInfraPendingDTO,
} from "@repo/sdk/src/types";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Container } from "@/shared/components/ui/Container";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Header } from "@/shared/components/ui/Header";
import { COMMON_ROUTES } from "../../../../../../paths";
import type { BoardsDictionary } from "../../../../(components)/boardConfigIssueMessage";
import { ChangeDecisionDialog } from "../../../../(components)/ChangeDecisionDialog";
import { CycleActivity } from "../../../../(components)/CycleActivity";
import { CycleDecisionTabs } from "../../../../(components)/CycleDecisionTabs";
import { CycleInfraPending } from "../../../../(components)/CycleInfraPending";
import { CycleQueue } from "../../../../(components)/CycleQueue";
import { CycleSummary } from "../../../../(components)/CycleSummary";
import { cycleCounters } from "../../../../(components)/cycleCounters";
import { cycleForecastOf } from "../../../../(components)/cycleForecastOf";
import { cyclePauseState } from "../../../../(components)/cyclePauseState";
import { cycleProgress } from "../../../../(components)/cycleProgress";
import { DetailModeSwitch } from "../../../../(components)/DetailModeSwitch";
import {
    EmbeddedDetail,
    loadErrorMessage,
    routeParamOf,
} from "../../../../(components)/EmbeddedDetail";
import { StopCycleDialog } from "../../../../(components)/StopCycleDialog";
import {
    type MarkInfraPendingInput,
    useBoardCardCrud,
} from "../../../../(hooks)/useBoardCardCrud";
import { useBoardCycleCrud } from "../../../../(hooks)/useBoardCycleCrud";
import { useFindBoardById } from "../../../../(hooks)/useFindBoardById";
import { useFindBoardCycleById } from "../../../../(hooks)/useFindBoardCycleById";
import { useFindBoardStageEstimates } from "../../../../(hooks)/useFindBoardStageEstimates";

function CycleConversation({
    board,
    boardsDictionary,
    detail,
    embedded,
    canTrigger,
}: {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
    detail: CycleDetailDTO;
    embedded: boolean;
    canTrigger: boolean;
}) {
    const [changing, setChanging] = useState<CycleDecisionDTO | null>(null);
    const { reviewDecisionMutation } = useBoardCycleCrud(board.id);
    const cycleId = detail.cycle.id;
    const review = {
        canReview: canTrigger,
        isPending: reviewDecisionMutation.isPending,
        onAgree: (decision: CycleDecisionDTO) =>
            reviewDecisionMutation.mutate({
                cycleId,
                verdict: "agree",
                eventId: decision.eventId,
                index: decision.index,
            }),
        onChange: setChanging,
    };
    return (
        <div
            className={cn(
                "grid min-w-0 gap-8",
                !embedded && "lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start"
            )}
        >
            <CycleDecisionTabs
                boardsDictionary={boardsDictionary}
                config={board.config}
                cycle={detail.cycle}
                decisions={detail.decisions}
                review={review}
            />
            <ChangeDecisionDialog
                boardsDictionary={boardsDictionary}
                cards={detail.cards}
                config={board.config}
                cycle={detail.cycle}
                decision={changing}
                decisions={detail.decisions}
                isPending={reviewDecisionMutation.isPending}
                onCancel={() => setChanging(null)}
                onConfirm={async (decision, answer) => {
                    await reviewDecisionMutation.mutateAsync({
                        cycleId,
                        verdict: "change",
                        eventId: decision.eventId,
                        index: decision.index,
                        answer,
                    });
                    setChanging(null);
                }}
            />
            <CycleActivity
                activity={detail.activity}
                boardsDictionary={boardsDictionary}
                cards={detail.cards}
                config={board.config}
                cycle={detail.cycle}
                links={{
                    owner: board.repository.owner,
                    name: board.repository.name,
                    ref: board.config.baseBranch,
                    documentPath: "",
                }}
                placement={embedded ? "stacked" : "aside"}
                queueChanges={detail.queueChanges}
            />
        </div>
    );
}

function infraPendingToggle(
    canTrigger: boolean,
    mark: (input: MarkInfraPendingInput) => void
) {
    return canTrigger
        ? (item: CycleInfraPendingDTO) =>
              mark({
                  slug: item.slug,
                  eventId: item.eventId,
                  index: item.index,
                  done: item.done === null,
              })
        : undefined;
}

type CycleDetailClientProps = {
    embedded?: { boardId: string; cycleId: string };
};

export function CycleDetailClient({ embedded }: CycleDetailClientProps = {}) {
    const params = useParams<{ id: string; cycleId: string }>();
    const id = routeParamOf(embedded?.boardId, params.id);
    const cycleId = routeParamOf(embedded?.cycleId, params.cycleId);
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const cyclesCopy = boardsDictionary.cycles;
    const [isStopOpen, setIsStopOpen] = useState(false);

    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: detail,
        isLoading: isCycleLoading,
        error: cycleError,
    } = useFindBoardCycleById(id, cycleId);
    const { data: stageEstimates } = useFindBoardStageEstimates(id, {
        enabled: detail?.cycle.status === "running",
    });
    const { stopCycleMutation, pauseCycleMutation, resumeCycleMutation } =
        useBoardCycleCrud(id);
    const { markInfraPendingMutation } = useBoardCardCrud(id);

    const error = boardError ?? cycleError;
    const isLoading = isBoardLoading || isCycleLoading;
    const shownError =
        loadErrorMessage(error, locale) ??
        (detail || isLoading ? null : cyclesCopy.detail.notFound);
    const canTrigger = canTriggerStages(board?.access.effectiveRole ?? null);
    const stages = board?.config.stages ?? [];

    const content =
        detail && board ? (
            <div className="flex w-full min-w-0 flex-col gap-8">
                <CycleSummary
                    boardsDictionary={boardsDictionary}
                    canControl={canTrigger}
                    config={board.config}
                    counters={cycleCounters(
                        detail.cycle,
                        detail.cards,
                        detail.decisions,
                        new Date()
                    )}
                    cycle={detail.cycle}
                    isPausePending={
                        pauseCycleMutation.isPending ||
                        resumeCycleMutation.isPending
                    }
                    onPause={() => pauseCycleMutation.mutate(detail.cycle.id)}
                    onResume={() => resumeCycleMutation.mutate(detail.cycle.id)}
                    onStop={() => setIsStopOpen(true)}
                    pauseState={cyclePauseState(detail.cycle, detail.cards)}
                />
                {detail.cycle.status === "queued" ? (
                    <EmptyState
                        description={cyclesCopy.detail.progress.queuedHint}
                    />
                ) : (
                    <CycleQueue
                        backlog={board.config.backlog}
                        boardsDictionary={boardsDictionary}
                        canTrigger={canTrigger}
                        cards={detail.cards}
                        cardUrl={(slug) => routes.boards.card(id, slug).url}
                        cycle={detail.cycle}
                        forecast={cycleForecastOf({
                            cycle: detail.cycle,
                            cards: detail.cards,
                            config: board.config,
                            estimates: stageEstimates,
                            now: new Date(),
                        })}
                        rows={cycleProgress(detail.cycle, detail.cards, stages)}
                        stages={stages}
                    />
                )}
                <CycleInfraPending
                    boardsDictionary={boardsDictionary}
                    config={board.config}
                    cycle={detail.cycle}
                    infraPending={detail.infraPending}
                    isPending={markInfraPendingMutation.isPending}
                    onToggle={infraPendingToggle(
                        canTrigger,
                        markInfraPendingMutation.mutate
                    )}
                />
                <CycleConversation
                    board={board}
                    boardsDictionary={boardsDictionary}
                    canTrigger={canTrigger}
                    detail={detail}
                    embedded={Boolean(embedded)}
                />
                <StopCycleDialog
                    boardsDictionary={boardsDictionary}
                    isPending={stopCycleMutation.isPending}
                    onCancel={() => setIsStopOpen(false)}
                    onConfirm={() =>
                        stopCycleMutation.mutate(detail.cycle.id, {
                            onSettled: () => setIsStopOpen(false),
                        })
                    }
                    open={isStopOpen}
                />
            </div>
        ) : null;

    if (embedded) {
        return (
            <EmbeddedDetail error={shownError} isLoading={isLoading}>
                {content}
            </EmbeddedDetail>
        );
    }

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                    {
                        label: board?.name ?? cyclesCopy.detail.back,
                        href: routes.boards.cycles(id).url,
                    },
                ]}
                page={routes.boards.cycle(id, cycleId).label}
            />
            <Container
                header={
                    <div className="flex justify-end">
                        <DetailModeSwitch
                            boardsDictionary={boardsDictionary}
                            reopen={{
                                target: { kind: "cycle", cycleId },
                                href: routes.boards.cycle(id, cycleId).url,
                                baseHref: routes.boards.cycles(id).url,
                            }}
                        />
                    </div>
                }
                loadError={shownError}
                loading={isLoading}
            >
                {content}
            </Container>
        </>
    );
}
