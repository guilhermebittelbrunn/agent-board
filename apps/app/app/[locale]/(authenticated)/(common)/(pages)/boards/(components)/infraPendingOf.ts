import type {
    CardEventViewDTO,
    InfraPendingDoneDTO,
} from "@repo/sdk/src/types";

export type InfraPendingItem = {
    eventId: string;
    index: number;
    stageKey: string | null;
    text: string;
    done: InfraPendingDoneDTO | null;
};

/** One item per text of each report, in the order of the events, with the open ones first. */
export function infraPendingOf(events: CardEventViewDTO[]): InfraPendingItem[] {
    const items = events.flatMap((event) =>
        event.type === "report"
            ? event.infraPending.map((text, index) => ({
                  eventId: event.id,
                  index,
                  stageKey: event.stageKey,
                  text,
                  done: event.infraPendingDone[index] ?? null,
              }))
            : []
    );
    return [
        ...items.filter((item) => item.done === null),
        ...items.filter((item) => item.done !== null),
    ];
}
