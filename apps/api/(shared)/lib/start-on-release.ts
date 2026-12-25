import { isHeldByDependencies } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { StartOnReleaseDecision } from "@/(shared)/repositories/card.repository";

/** A card already marked keeps who marked it first, and undoing works in any state. */
export function planStartOnRelease(
    card: CardRecord,
    enabled: boolean,
    mark: { userId: string; login: string; githubId: string; at: Date }
): StartOnReleaseDecision {
    const marked = card.startOnRelease != null;
    if (marked === enabled) {
        return { ok: true, patch: null };
    }
    if (!enabled) {
        return { ok: true, patch: { startOnRelease: null } };
    }
    return isHeldByDependencies(card)
        ? { ok: true, patch: { startOnRelease: mark } }
        : {
              ok: false,
              code: "CARD_START_ON_RELEASE_UNAVAILABLE",
              status: HTTP_STATUS.CONFLICT,
          };
}
