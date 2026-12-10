import type { BoardConfig } from "@repo/kanban-contract";
import {
    parseSpecFrontmatter,
    type SpecFrontmatter,
    type SpecFrontmatterErrorCode,
} from "@repo/kanban-contract/spec-frontmatter";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { GithubFile } from "./github/github-client";

/** Where the draft of a card lives: its own branch until it is merged. */
export function specDraftRef(
    card: Pick<CardRecord, "spec" | "branch">,
    config: BoardConfig
): string {
    return card.spec.ref ?? card.branch ?? config.baseBranch;
}

export type SpecDraftProblem =
    | { reason: "missing" }
    | { reason: "no_frontmatter" }
    | {
          reason: SpecFrontmatterErrorCode;
          line: number | null;
          message: string | null;
      }
    | { reason: "id_mismatch"; id: string; expected: string };

/** The draft's frontmatter when the board can approve it, or what stops it. */
export function checkSpecDraft(
    slug: string,
    file: GithubFile | null
):
    | { ok: true; spec: SpecFrontmatter }
    | { ok: false; problem: SpecDraftProblem } {
    if (file === null) {
        return { ok: false, problem: { reason: "missing" } };
    }
    const parsed = parseSpecFrontmatter(file.content);
    if (parsed === null) {
        return { ok: false, problem: { reason: "no_frontmatter" } };
    }
    if (!parsed.ok) {
        return {
            ok: false,
            problem: {
                reason: parsed.error.code,
                line: parsed.error.line,
                message: parsed.error.message,
            },
        };
    }
    if (parsed.spec.id !== slug) {
        return {
            ok: false,
            problem: {
                reason: "id_mismatch",
                id: parsed.spec.id,
                expected: slug,
            },
        };
    }
    return { ok: true, spec: parsed.spec };
}
