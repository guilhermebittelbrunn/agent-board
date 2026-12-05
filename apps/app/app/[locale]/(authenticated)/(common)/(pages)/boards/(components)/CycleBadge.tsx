import { Badge } from "@repo/design-system/components/ui/badge";
import Link from "next/link";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import type { CardCycleLink } from "./cardCycleMark";

/** Links to the cycle that runs the card or holds it in its queue. */
export function CycleBadge({
    link,
    boardsDictionary,
}: {
    link: CardCycleLink | null;
    boardsDictionary: BoardsDictionary;
}) {
    if (link === null) {
        return null;
    }
    const cardCopy = boardsDictionary.board.card;
    return (
        <Badge
            asChild
            className="self-start hover:bg-accent hover:text-foreground"
            variant="neutral"
        >
            <Link
                data-cycle-badge={link.pending ? "pending" : "running"}
                draggable={false}
                href={link.href}
            >
                {link.pending
                    ? cardCopy.cycleBadgePending
                    : cardCopy.cycleBadge}
            </Link>
        </Badge>
    );
}
