"use client";

import { getDictionary } from "@repo/internationalization/client";
import { PageTrail } from "@/shared/components/ui/PageTrail";
import { COMMON_ROUTES } from "../../../paths";
import { useFindBoardById } from "../(hooks)/useFindBoardById";
import { useFindBoardCardBySlug } from "../(hooks)/useFindBoardCardBySlug";
import { type BoardTrailSection, boardAncestors } from "./boardAncestors";
import type { DetailTarget } from "./detailOverlayContext";
import { isModifiedClick } from "./useOpenDetail";

type DetailOverlayTrailProps = {
    boardId: string;
    target: DetailTarget;
    onLeave: (href: string) => void;
};

const SECTION_OF: Record<DetailTarget["kind"], BoardTrailSection | undefined> =
    { card: undefined, cycle: "cycles", discovery: "discoveries" };

export function DetailOverlayTrail({
    boardId,
    target,
    onLeave,
}: DetailOverlayTrailProps) {
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale).boards;
    const { data: board } = useFindBoardById(boardId);
    const { data: card } = useFindBoardCardBySlug(
        boardId,
        target.kind === "card" ? target.slug : undefined
    );

    const pageLabel = () => {
        if (target.kind === "card") {
            return card?.title ?? routes.card(boardId, target.slug).label;
        }
        if (target.kind === "cycle") {
            return routes.cycle(boardId, target.cycleId).label;
        }
        return routes.discovery(boardId, target.discoveryId).label;
    };

    return (
        <PageTrail
            onStepClick={(event, href) => {
                if (!isModifiedClick(event)) {
                    event.preventDefault();
                    onLeave(href);
                }
            }}
            steps={[
                ...boardAncestors(
                    routes,
                    boardId,
                    board?.name,
                    SECTION_OF[target.kind]
                ),
                { label: pageLabel() },
            ]}
        />
    );
}
