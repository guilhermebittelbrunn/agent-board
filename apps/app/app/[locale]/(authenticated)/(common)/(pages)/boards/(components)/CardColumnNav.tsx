"use client";

import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@repo/design-system/components/ui/tooltip";
import { getDictionary } from "@repo/internationalization/client";
import type { CardDTO } from "@repo/sdk/src/types";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import Link from "next/link";
import { COMMON_ROUTES } from "../../../paths";
import { useFindBoardById } from "../(hooks)/useFindBoardById";
import { useFindBoardCardBySlug } from "../(hooks)/useFindBoardCardBySlug";
import { useListBoardCards } from "../(hooks)/useListBoardCards";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { columnNeighbors } from "./columnNeighbors";
import { useOpenDetail } from "./useOpenDetail";

type CardColumnNavProps = {
    boardId: string;
    slug: string;
    embedded: boolean;
    boardsDictionary: BoardsDictionary;
};

type NavButtonProps = {
    boardId: string;
    embedded: boolean;
    label: string;
    neighbor: CardDTO | null;
    icon: typeof ChevronUpIcon;
};

function NavButton({
    boardId,
    embedded,
    label,
    neighbor,
    icon: Icon,
}: NavButtonProps) {
    const { onDetailClick } = useOpenDetail();
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const icon = <Icon aria-hidden />;

    if (!neighbor) {
        return (
            <Button
                aria-label={label}
                disabled
                size="icon-sm"
                type="button"
                variant="ghost"
            >
                {icon}
            </Button>
        );
    }

    const href = routes.boards.card(boardId, neighbor.slug).url;
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Link
                    aria-label={label}
                    className={buttonVariants({
                        size: "icon-sm",
                        variant: "ghost",
                    })}
                    href={href}
                    onClick={
                        embedded
                            ? onDetailClick(
                                  { kind: "card", slug: neighbor.slug },
                                  href
                              )
                            : undefined
                    }
                    prefetch={false}
                    replace={!embedded}
                >
                    {icon}
                </Link>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

/** Steps to the card above and below the open one, in the order its Kanban column shows. */
export function CardColumnNav({
    boardId,
    slug,
    embedded,
    boardsDictionary,
}: CardColumnNavProps) {
    const { data: board } = useFindBoardById(boardId);
    const { data: card } = useFindBoardCardBySlug(boardId, slug);
    const { data: cards } = useListBoardCards(boardId);
    const copy = boardsDictionary.cardDetail.columnNav;
    const { previous, next } =
        board && card && cards.length > 0
            ? columnNeighbors(cards, card, board.config)
            : { previous: null, next: null };

    return (
        <TooltipProvider>
            <div className="flex items-center gap-0.5">
                <NavButton
                    boardId={boardId}
                    embedded={embedded}
                    icon={ChevronUpIcon}
                    label={copy.previous}
                    neighbor={previous}
                />
                <NavButton
                    boardId={boardId}
                    embedded={embedded}
                    icon={ChevronDownIcon}
                    label={copy.next}
                    neighbor={next}
                />
            </div>
        </TooltipProvider>
    );
}
