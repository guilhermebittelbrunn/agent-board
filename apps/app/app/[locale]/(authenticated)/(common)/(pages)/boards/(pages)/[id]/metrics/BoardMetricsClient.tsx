"use client";

import {
    Alert,
    AlertDescription,
} from "@repo/design-system/components/ui/alert";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
} from "@repo/design-system/components/ui/empty";
import { getDictionary } from "@repo/internationalization/client";
import {
    DEFAULT_FLOW_METRICS_PERIOD,
    DEFAULT_STALLED_DAYS,
    type FlowMetricsPeriod,
    findPullRequestStage,
    isFlowMetricsPeriod,
    isStalledDays,
    type StalledDays,
} from "@repo/kanban-contract";
import type { BoardFlowMetricsDTO, BoardViewDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import {
    useParams,
    usePathname,
    useRouter,
    useSearchParams,
} from "next/navigation";
import { Container } from "@/shared/components/ui/Container";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { FALLBACK_DISPLAY_TIME_ZONE } from "@/shared/lib/displayTimeZone";
import { useFormatDisplayTime } from "@/shared/lib/formatDisplayDateTime";
import { useDisplayTimeZone } from "@/shared/providers/DisplayTimeZoneProvider";
import { BoardBreadcrumb } from "../../../(components)/BoardBreadcrumb";
import { BoardSearchTrigger } from "../../../(components)/BoardSearchTrigger";
import { fillMessage } from "../../../(components)/boardConfigIssueMessage";
import { FlowDeliveries } from "../../../(components)/FlowDeliveries";
import { FlowMetricsPeriodToggle } from "../../../(components)/FlowMetricsPeriodToggle";
import { FlowMetricsSummary } from "../../../(components)/FlowMetricsSummary";
import { FlowMetricsTables } from "../../../(components)/FlowMetricsTables";
import { isFlowMetricsEmpty } from "../../../(components)/flowMetricsRows";
import { StalledCards } from "../../../(components)/StalledCards";
import { withSearchParam } from "../../../(components)/withSearchParam";
import { useFindBoardById } from "../../../(hooks)/useFindBoardById";
import { useFindBoardFlowMetrics } from "../../../(hooks)/useFindBoardFlowMetrics";

const PERIOD_PARAM = "period";
const STALLED_PARAM = "stalled";

function formatDay(day: string, locale: string): string {
    return new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    }).format(new Date(`${day}T00:00:00Z`));
}

function MetricsBody({
    board,
    metrics,
    stalledDays,
    onStalledDaysChange,
}: {
    board: BoardViewDTO;
    metrics: BoardFlowMetricsDTO;
    stalledDays: StalledDays;
    onStalledDaysChange: (days: StalledDays) => void;
}) {
    const formatTime = useFormatDisplayTime();
    const { dictionary, locale } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const copy = boardsDictionary.metrics;
    const range = {
        from: formatDay(metrics.firstDay, locale),
        to: formatDay(metrics.lastDay, locale),
    };

    return (
        <div className="flex flex-col gap-6">
            <p className="text-muted-foreground text-sm">
                {fillMessage(copy.range, {
                    ...range,
                    time: formatTime(metrics.computedAt),
                })}
            </p>
            {metrics.truncated ? (
                <Alert>
                    <AlertDescription>{copy.truncated}</AlertDescription>
                </Alert>
            ) : null}
            <FlowMetricsSummary
                boardsDictionary={boardsDictionary}
                config={board.config}
                metrics={metrics}
                pullRequestStageKey={
                    findPullRequestStage(board.config)?.key ?? null
                }
            />
            <StalledCards
                boardId={board.id}
                boardsDictionary={boardsDictionary}
                config={board.config}
                days={stalledDays}
                onDaysChange={onStalledDaysChange}
            />
            <FlowDeliveries
                boardId={board.id}
                boardsDictionary={boardsDictionary}
                metrics={metrics}
                range={range}
            />
            {isFlowMetricsEmpty(metrics) ? (
                <Empty className="border">
                    <EmptyHeader>
                        <EmptyDescription>{copy.empty}</EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : null}
            <FlowMetricsTables
                boardsDictionary={boardsDictionary}
                config={board.config}
                metrics={metrics}
            />
        </div>
    );
}

export function BoardMetricsClient() {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const requestedPeriod = Number(searchParams.get(PERIOD_PARAM));
    const period: FlowMetricsPeriod = isFlowMetricsPeriod(requestedPeriod)
        ? requestedPeriod
        : DEFAULT_FLOW_METRICS_PERIOD;
    const requestedDays = Number(searchParams.get(STALLED_PARAM));
    const stalledDays = isStalledDays(requestedDays)
        ? requestedDays
        : DEFAULT_STALLED_DAYS;
    const changeStalledDays = (next: StalledDays) =>
        window.history.replaceState(
            null,
            "",
            withSearchParam(
                pathname,
                searchParams,
                STALLED_PARAM,
                next === DEFAULT_STALLED_DAYS ? null : String(next)
            )
        );
    const timeZone = useDisplayTimeZone() ?? FALLBACK_DISPLAY_TIME_ZONE;
    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: metrics,
        isLoading: areMetricsLoading,
        error: metricsError,
    } = useFindBoardFlowMetrics(id, period, timeZone);
    const { dictionary, locale } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const copy = boardsDictionary.metrics;

    const error = boardError ?? metricsError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || areMetricsLoading;

    return (
        <Container
            header={
                <div className="flex flex-col gap-2 md:gap-4">
                    <BoardBreadcrumb
                        boardId={id}
                        boardName={board?.name}
                        side={
                            <BoardSearchTrigger
                                boardsDictionary={boardsDictionary}
                                compact
                            />
                        }
                        trail={[{ label: boardsDictionary.nav.metrics }]}
                    />
                    <PageHeader
                        actions={
                            <FlowMetricsPeriodToggle
                                boardsDictionary={boardsDictionary}
                                onChange={(next) =>
                                    router.replace(
                                        withSearchParam(
                                            pathname,
                                            searchParams,
                                            PERIOD_PARAM,
                                            String(next)
                                        ),
                                        { scroll: false }
                                    )
                                }
                                value={period}
                            />
                        }
                        description={copy.description}
                        title={copy.title}
                    />
                </div>
            }
            loadError={
                loadError ??
                (isLoading || (board && metrics) ? null : copy.loadError)
            }
            loading={isLoading}
        >
            {board && metrics ? (
                <MetricsBody
                    board={board}
                    metrics={metrics}
                    onStalledDaysChange={changeStalledDays}
                    stalledDays={stalledDays}
                />
            ) : null}
        </Container>
    );
}
