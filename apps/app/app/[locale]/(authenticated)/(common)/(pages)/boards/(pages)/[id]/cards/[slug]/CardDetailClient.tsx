"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Card } from "@repo/design-system/components/ui/card";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from "@repo/design-system/components/ui/empty";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { canPrioritizeCards, canTriggerStages } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useQueryClient } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { type ReactNode, useContext } from "react";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { queryKeys } from "@/shared/lib/queryKeys";
import { COMMON_ROUTES } from "../../../../../../paths";
import { BacklogApproveButton } from "../../../../(components)/BacklogApproveButton";
import { boardColumnTitle } from "../../../../(components)/boardColumnTitle";
import {
    type BoardsDictionary,
    fillMessage,
} from "../../../../(components)/boardConfigIssueMessage";
import { CardActivityPanel } from "../../../../(components)/CardActivityPanel";
import { CardContentTabs } from "../../../../(components)/CardContentTabs";
import { CardNextStep } from "../../../../(components)/CardNextStep";
import { CardPendingQuestions } from "../../../../(components)/CardPendingQuestions";
import { CardPullRequest } from "../../../../(components)/CardPullRequest";
import {
    type CardRunCommand,
    CardRunControls,
} from "../../../../(components)/CardRunControls";
import { CardTurnBadge } from "../../../../(components)/CardTurnBadge";
import { blockerMessage } from "../../../../(components)/cardBlockerMessage";
import { DetailModeSwitch } from "../../../../(components)/DetailModeSwitch";
import { DetailOverlayContext } from "../../../../(components)/detailOverlayContext";
import {
    EmbeddedDetail,
    routeParamOf,
} from "../../../../(components)/EmbeddedDetail";
import { githubFileUrl } from "../../../../(components)/githubFileUrl";
import { groupCardsByColumn } from "../../../../(components)/groupCardsByColumn";
import { SpecDraftDetail } from "../../../../(components)/SpecDraftDetail";
import { SpecMarkdown } from "../../../../(components)/SpecMarkdown";
import { SpecStatusBadge } from "../../../../(components)/SpecStatusBadge";
import { StageRunDialogs } from "../../../../(components)/StageRunDialogs";
import { shortSha } from "../../../../(components)/shortSha";
import { useStageRunDialogs } from "../../../../(components)/useStageRunDialogs";
import { useFindBoardById } from "../../../../(hooks)/useFindBoardById";
import { useFindBoardCardBySlug } from "../../../../(hooks)/useFindBoardCardBySlug";
import { useFindCardSpecBySlug } from "../../../../(hooks)/useFindCardSpecBySlug";
import { useSpecDraftCrud } from "../../../../(hooks)/useSpecDraftCrud";
import { CardDetailSkeleton, SpecSkeleton } from "./CardDetailSkeleton";

type CardSectionProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

function columnTitleOf(
    board: BoardViewDTO,
    card: CardDTO,
    boardsDictionary: BoardsDictionary
): string {
    const { columns } = groupCardsByColumn([card], board.config);
    const column = columns.find((grouped) => grouped.cards.length > 0)?.column;
    return column
        ? boardColumnTitle(column, boardsDictionary)
        : boardsDictionary.board.notReady.title;
}

const LINK_CLASS =
    "text-signal underline-offset-2 transition-colors hover:underline";

function AsidePanel({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    return (
        <Card className="gap-3 p-4">
            <h2 className="font-semibold text-sm tracking-tight">{title}</h2>
            {children}
        </Card>
    );
}

/** State, column and branch under the page title; a draft shows its own strip instead. */
function CardHeaderMeta({ board, card, boardsDictionary }: CardSectionProps) {
    const cardCopy = boardsDictionary.board.card;
    return (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5">
            {card.doneBySync ? (
                <Badge dot variant="success">
                    {cardCopy.doneBySync}
                </Badge>
            ) : (
                <CardTurnBadge
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
            )}
            {card.orphan ? (
                <Badge variant="outline">{cardCopy.orphan}</Badge>
            ) : null}
            <span>
                {fillMessage(boardsDictionary.cardDetail.inColumn, {
                    column: columnTitleOf(board, card, boardsDictionary),
                })}
            </span>
            {card.branch ? (
                <span className="inline-flex min-w-0 items-center gap-1">
                    <GitBranch aria-hidden className="size-3.5 shrink-0" />
                    <span
                        className="break-all font-mono text-xs"
                        translate="no"
                    >
                        {card.branch}
                    </span>
                </span>
            ) : null}
        </span>
    );
}

/** Why the card stopped and the run buttons; hidden when there is nothing to say or do. */
function CardRunRow({
    board,
    card,
    boardsDictionary,
    onRunCommand,
}: CardSectionProps & {
    onRunCommand: (card: CardDTO, command: CardRunCommand) => void;
}) {
    if (card.doneBySync) {
        return (
            <p className="max-w-[70ch] text-muted-foreground text-sm">
                {boardsDictionary.cardDetail.doneBySync}
            </p>
        );
    }
    return (
        <div className="not-has-[button,p,span]:hidden">
            <CardRunControls
                board={board}
                boardsDictionary={boardsDictionary}
                canTrigger={canTriggerStages(board.access.effectiveRole)}
                card={card}
                onCommand={onRunCommand}
                showOrphan={false}
                showState={false}
            />
        </div>
    );
}

function CardDetails({ board, card, boardsDictionary }: CardSectionProps) {
    const detailCopy = boardsDictionary.cardDetail;
    const formatDateTime = useFormatDisplayDateTime();
    const { approveSpecMutation } = useSpecDraftCrud(board.id);
    const blockers = card.lane === "tasks" ? card.blockers : [];
    const specUrl = githubFileUrl(
        board.repository.owner,
        board.repository.name,
        card.spec.ref ?? board.config.baseBranch,
        card.spec.path
    );

    return (
        <AsidePanel title={detailCopy.details}>
            <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
                <dt className="text-muted-foreground">{detailCopy.column}</dt>
                <dd>{columnTitleOf(board, card, boardsDictionary)}</dd>
                <dt className="text-muted-foreground">{detailCopy.branch}</dt>
                <dd
                    className="break-all font-mono text-xs leading-5"
                    translate="no"
                >
                    {card.branch ?? boardsDictionary.wizard.rules.none}
                </dd>
                <dt className="text-muted-foreground">{detailCopy.spec}</dt>
                <dd className="flex min-w-0 flex-col items-start gap-1">
                    <a
                        className={`break-all font-mono text-xs leading-5 ${LINK_CLASS}`}
                        href={specUrl}
                        rel="noreferrer noopener"
                        target="_blank"
                        translate="no"
                    >
                        {card.spec.path}
                    </a>
                    {card.orphan ? null : (
                        <SpecStatusBadge
                            boardsDictionary={boardsDictionary}
                            status={card.spec.status}
                        />
                    )}
                </dd>
                {blockers.length > 0 ? (
                    <>
                        <dt className="text-muted-foreground">
                            {detailCopy.blockers}
                        </dt>
                        <dd>
                            <ul
                                className="flex flex-col gap-1.5"
                                id={`card-blockers-${card.slug}`}
                            >
                                {blockers.map((blocker) => (
                                    <li
                                        className="flex flex-col gap-0.5"
                                        key={`${blocker.reason}-${"slug" in blocker ? blocker.slug : ""}`}
                                    >
                                        <span>
                                            {blockerMessage(
                                                blocker,
                                                boardsDictionary
                                            )}
                                        </span>
                                        {blocker.reason ===
                                            "frontmatter_invalid" &&
                                        blocker.error.message ? (
                                            <code className="break-words font-mono text-muted-foreground text-xs">
                                                {blocker.error.message}
                                            </code>
                                        ) : null}
                                    </li>
                                ))}
                            </ul>
                        </dd>
                    </>
                ) : null}
                {card.specApproval ? (
                    <>
                        <dt className="text-muted-foreground">
                            {detailCopy.approval}
                        </dt>
                        <dd>
                            {fillMessage(
                                boardsDictionary.drafts.detail.approvedBy,
                                {
                                    login: card.specApproval.login,
                                    date: formatDateTime(card.specApproval.at),
                                }
                            )}
                        </dd>
                    </>
                ) : null}
            </dl>
            <BacklogApproveButton
                backlog={board.config.backlog}
                boardsDictionary={boardsDictionary}
                canApprove={canPrioritizeCards(board.access.effectiveRole)}
                card={card}
                isApproving={approveSpecMutation.isPending}
                onApprove={(target) => approveSpecMutation.mutate(target)}
                reasonId={`card-blockers-${card.slug}`}
            />
        </AsidePanel>
    );
}

function SpecSection({ board, card, boardsDictionary }: CardSectionProps) {
    const { locale } = getDictionary();
    const detailCopy = boardsDictionary.cardDetail;
    const {
        data: spec,
        isLoading,
        error,
    } = useFindCardSpecBySlug(board.id, card.slug);

    if (isLoading) {
        return <SpecSkeleton />;
    }
    if (error || !spec) {
        return (
            <LoadErrorState
                message={
                    error
                        ? handleClientError(new FormattedError(error, locale))
                        : detailCopy.specLoadError
                }
            />
        );
    }
    if (spec.content === null) {
        return (
            <Empty className="border border-border border-dashed">
                <EmptyHeader>
                    <EmptyTitle>{detailCopy.specMissing}</EmptyTitle>
                    <EmptyDescription>
                        {fillMessage(detailCopy.specMissingHint, {
                            path: spec.path,
                            ref: spec.ref,
                        })}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }

    return (
        <Card className="gap-5 p-4 sm:p-6">
            <span
                className="break-all font-mono text-muted-foreground text-xs"
                translate="no"
            >
                {spec.path}{" "}
                {fillMessage(detailCopy.specAt, {
                    ref: spec.ref,
                    sha: shortSha(spec.sha ?? ""),
                })}
            </span>
            <SpecMarkdown
                content={spec.content}
                links={{
                    owner: board.repository.owner,
                    name: board.repository.name,
                    ref: spec.ref,
                    documentPath: spec.path,
                }}
            />
        </Card>
    );
}

/**
 * A card in Drafts gets the spec draft layout; every other card reads as a document: run
 * controls, questions and the timeline in the main column, pull request and facts aside.
 */
function CardPageBody({
    board,
    card,
    boardsDictionary,
    embedded,
    onRunCommand,
    onDiscarded,
}: CardSectionProps & {
    embedded: boolean;
    onRunCommand: (card: CardDTO, command: CardRunCommand) => void;
    onDiscarded: () => void;
}) {
    const { dictionary, locale } = getDictionary();
    const questions = (
        <CardPendingQuestions
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
        />
    );
    const activityPlacement = embedded ? "stacked" : "aside";
    if (card.lane === "drafts") {
        return (
            <SpecDraftDetail
                activity={
                    <CardActivityPanel
                        board={board}
                        boardsDictionary={boardsDictionary}
                        card={card}
                        placement={activityPlacement}
                    />
                }
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
                embedded={embedded}
                onDiscarded={onDiscarded}
                onRunCommand={onRunCommand}
                questions={questions}
            />
        );
    }
    const activity = (
        <CardActivityPanel
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
            placement={activityPlacement}
        />
    );
    return (
        <div
            className={cn(
                "grid w-full min-w-0 grid-cols-1 gap-6",
                !embedded &&
                    "lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_21rem]"
            )}
        >
            <div className="flex min-w-0 flex-col gap-6">
                <CardNextStep
                    boardsDictionary={boardsDictionary}
                    card={card}
                    config={board.config}
                    credentialsHref={
                        COMMON_ROUTES(dictionary, locale).boards.credentials(
                            board.id
                        ).url
                    }
                />
                <CardRunRow
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                    onRunCommand={onRunCommand}
                />
                {questions}
                <CardContentTabs
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                    task={
                        <SpecSection
                            board={board}
                            boardsDictionary={boardsDictionary}
                            card={card}
                        />
                    }
                />
            </div>
            <aside className="flex min-w-0 flex-col gap-4">
                <CardPullRequest
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
                <CardDetails
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
                {activity}
            </aside>
        </div>
    );
}

function headerMetaOf(
    board: BoardViewDTO | undefined,
    card: CardDTO | undefined,
    boardsDictionary: BoardsDictionary
): ReactNode {
    if (!(board && card) || card.lane === "drafts") {
        return;
    }
    return (
        <CardHeaderMeta
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
        />
    );
}

type CardDetailClientProps = {
    embedded?: { boardId: string; slug: string };
};

export function CardDetailClient({ embedded }: CardDetailClientProps = {}) {
    const params = useParams<{ id: string; slug: string }>();
    const id = routeParamOf(embedded?.boardId, params.id);
    const slug = routeParamOf(embedded?.slug, params.slug);
    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: card,
        isLoading: isCardLoading,
        error: cardError,
    } = useFindBoardCardBySlug(id, slug);
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const detailCopy = boardsDictionary.cardDetail;

    const error = boardError ?? cardError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || isCardLoading;
    const title = card?.title ?? routes.boards.card(id, slug).label;
    const queryClient = useQueryClient();
    const boardCards =
        queryClient.getQueryData<CardDTO[]>(queryKeys.boards.cards(id)) ??
        (card ? [card] : []);
    const router = useRouter();
    const overlay = useContext(DetailOverlayContext);
    const { onCommand } = useStageRunDialogs({ boardId: id, boardsDictionary });

    const onDiscarded = () => {
        if (embedded && overlay) {
            overlay.close();
            return;
        }
        router.push(routes.boards.detail(id).url);
    };
    const body =
        board && card ? (
            <CardPageBody
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
                embedded={Boolean(embedded)}
                onDiscarded={onDiscarded}
                onRunCommand={onCommand}
            />
        ) : (
            <CardDetailSkeleton />
        );
    const shownError =
        loadError ??
        (isLoading || (board && card) ? null : detailCopy.loadError);

    if (embedded) {
        return (
            <>
                <EmbeddedDetail
                    error={shownError}
                    header={
                        <PageHeader
                            description={headerMetaOf(
                                board,
                                card,
                                boardsDictionary
                            )}
                            title={title}
                        />
                    }
                    isLoading={false}
                >
                    {body}
                </EmbeddedDetail>
                <StageRunDialogs
                    board={board}
                    boardId={id}
                    boardsDictionary={boardsDictionary}
                    cards={boardCards}
                />
            </>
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
                        label: board?.name ?? routes.boards.detail(id).label,
                        href: routes.boards.detail(id).url,
                    },
                ]}
                page={title}
            />
            <Container
                header={
                    <PageHeader
                        actions={
                            <DetailModeSwitch
                                boardsDictionary={boardsDictionary}
                            />
                        }
                        description={headerMetaOf(
                            board,
                            card,
                            boardsDictionary
                        )}
                        title={title}
                    />
                }
                loadError={shownError}
            >
                {body}
            </Container>
            <StageRunDialogs
                board={board}
                boardId={id}
                boardsDictionary={boardsDictionary}
                cards={boardCards}
            />
        </>
    );
}
