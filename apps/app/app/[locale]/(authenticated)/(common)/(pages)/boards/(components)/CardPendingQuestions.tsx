"use client";

import { canAnswerQuestions } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardEventViewDTO,
} from "@repo/sdk/src/types";
import { useCardEventCrud } from "../(hooks)/useCardEventCrud";
import { useListCardEvents } from "../(hooks)/useListCardEvents";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { CardQuestions } from "./CardQuestions";

type CardPendingQuestionsProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

function pendingQuestionsOf(card: CardDTO, events: CardEventViewDTO[]) {
    const pending = card.pendingAsk;
    if (pending === null) {
        return null;
    }
    const event = events.find((candidate) => candidate.id === pending.eventId);
    return event?.type === "question" ? event : null;
}

export function CardPendingQuestions({
    board,
    card,
    boardsDictionary,
}: CardPendingQuestionsProps) {
    const { data: events } = useListCardEvents(board.id, card.slug);
    const { answerMutation } = useCardEventCrud(board.id, card.slug);
    const canAnswer = canAnswerQuestions(board.access.effectiveRole);
    const pendingQuestions = pendingQuestionsOf(card, events);

    if (!(pendingQuestions && card.pendingAsk)) {
        return null;
    }
    return (
        <>
            <CardQuestions
                boardsDictionary={boardsDictionary}
                canAnswer={canAnswer}
                config={board.config}
                isSubmitting={answerMutation.isPending}
                key={pendingQuestions.id}
                onAnswer={(answers) =>
                    answerMutation.mutateAsync({
                        questionEventId: pendingQuestions.id,
                        answers,
                    })
                }
                questions={pendingQuestions.questions}
                resumes={board.executor !== null}
                stageKey={card.pendingAsk.stageKey}
            />
            {canAnswer ? <div aria-hidden className="h-16 md:hidden" /> : null}
        </>
    );
}
