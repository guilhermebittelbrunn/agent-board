import { type ColumnColor, stageColumnId } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";

/** Literal class names, so Tailwind finds each one. */
const LANE_CLASS: Record<ColumnColor, string> = {
    slate: "bg-lane-slate text-lane-slate-foreground",
    blue: "bg-lane-blue text-lane-blue-foreground",
    violet: "bg-lane-violet text-lane-violet-foreground",
    teal: "bg-lane-teal text-lane-teal-foreground",
    green: "bg-lane-green text-lane-green-foreground",
    amber: "bg-lane-amber text-lane-amber-foreground",
    orange: "bg-lane-orange text-lane-orange-foreground",
    rose: "bg-lane-rose text-lane-rose-foreground",
};

export function columnColorClass(color: ColumnColor | null | undefined) {
    return color ? LANE_CLASS[color] : "";
}

/** `null` for a column `board.yml` no longer declares and for the not-ready group. */
export function columnColorOf(
    columnId: string,
    colors: Record<string, ColumnColor>
): ColumnColor | null {
    return colors[columnId] ?? null;
}

export function cardColumnId(
    card: Pick<CardDTO, "lane" | "ready" | "stageKey">
): string | null {
    if (card.lane === "stage") {
        return card.stageKey ? stageColumnId(card.stageKey) : null;
    }
    if (card.lane === "tasks") {
        return card.ready ? "tasks" : null;
    }
    return card.lane;
}
