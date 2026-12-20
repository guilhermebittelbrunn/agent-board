/**
 * Copies of `maskSessionSecrets` and the session limits from `@repo/kanban-contract` (see
 * `config.ts` for why this CLI cannot import the package at run time). `runnerConstants.test.ts`
 * fails when they drift.
 */
export const SECRET_MASK = "***";
export const RUN_SESSION_BATCH_MAX = 100;
export const RUN_SESSION_MAX_EVENTS = 600;
export const RUN_SESSION_TEXT_MAX = 500;
export const RUN_SESSION_TOOL_DETAIL_MAX = 200;
export const RUN_SESSION_TOOL_NAME_MAX = 100;
export const RUN_SESSION_DENIAL_RULE_MAX = 500;
export const RUN_SESSION_DENIAL_RULES_MAX = 5;

const SECRET_PATTERNS: readonly RegExp[] = [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*/g,
    /kb[lr]_[A-Za-z0-9_-]{8,}/g,
    /gh[pousr]_[A-Za-z0-9]{36,}/g,
    /github_pat_[A-Za-z0-9_]{22,}/g,
    /sk-[A-Za-z0-9_-]{20,}/g,
    /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
    /AIza[A-Za-z0-9_-]{35}/g,
    /xox[abprs]-[A-Za-z0-9-]{10,}/g,
    /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g,
];
const BEARER = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{20,}/gi;
const ASSIGNED_SECRET =
    /(\b[\w-]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)[\w-]*\s*[=:]\s*["']?)[^\s"'&,;]{8,}/gi;

/** Run on the whole text before cutting it: a cut token prefix can fall under a pattern's minimum. */
export function maskSecrets(text: string): string {
    let masked = text;
    for (const pattern of SECRET_PATTERNS) {
        masked = masked.replace(pattern, SECRET_MASK);
    }
    return masked
        .replace(BEARER, `$1${SECRET_MASK}`)
        .replace(ASSIGNED_SECRET, `$1${SECRET_MASK}`);
}
