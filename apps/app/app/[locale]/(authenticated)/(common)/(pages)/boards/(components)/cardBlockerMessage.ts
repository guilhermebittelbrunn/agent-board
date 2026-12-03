import type { CardBlocker } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { specStatusLabel } from "./SpecStatusBadge";

const FRONTMATTER_ERROR_KEY = {
    yaml_invalid: "yamlInvalid",
    not_a_mapping: "notAMapping",
    id_missing: "idMissing",
    status_missing: "statusMissing",
} as const;

/** Why a spec is kept out of the Tasks queue, in the words of the board. */
export function blockerMessage(
    blocker: CardBlocker,
    boardsDictionary: BoardsDictionary
): string {
    const copy = boardsDictionary.board.blockers;
    switch (blocker.reason) {
        case "frontmatter_invalid": {
            const { code, line } = blocker.error;
            const base =
                line === null
                    ? copy.frontmatterInvalidNoLine
                    : fillMessage(copy.frontmatterInvalid, { line });
            return code === "yaml_invalid" && line !== null
                ? base
                : fillMessage(copy.frontmatterReason, {
                      message: base,
                      reason: copy.frontmatterErrors[
                          FRONTMATTER_ERROR_KEY[code]
                      ],
                  });
        }
        case "status_blocked":
            return fillMessage(copy.statusBlocked, {
                status: specStatusLabel(blocker.status, boardsDictionary),
            });
        case "dependency_pending":
            return blocker.status === null
                ? fillMessage(copy.dependencyUnreadable, { slug: blocker.slug })
                : fillMessage(copy.dependencyPending, {
                      slug: blocker.slug,
                      status: specStatusLabel(blocker.status, boardsDictionary),
                  });
        case "dependency_missing":
            return fillMessage(copy.dependencyMissing, { slug: blocker.slug });
        default:
            return "";
    }
}
