import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import type { AgentCallContext } from "@/(shared)/lib/agent-contract/agent-context";
import {
    isRunTokenExpired,
    matchesRunToken,
} from "@/(shared)/lib/agent-contract/run-token";
import {
    parseRunToken,
    readBearer,
} from "@/(shared)/lib/agent-contract/run-token-format";
import { withFirestoreQuota } from "@/(shared)/lib/firestore-quota";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { backlogAuditRepository } from "@/(shared)/repositories/backlog-audit.repository";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";

type TokenRefusal = "AGENT_TOKEN_INVALID" | "AGENT_TOKEN_EXPIRED";

const refuseToken = (code: TokenRefusal): Response =>
    Response.json(
        { error: { code } },
        {
            status: HTTP_STATUS.UNAUTHORIZED,
            headers: { "WWW-Authenticate": "Bearer" },
        }
    );

const notFound = (
    code:
        | "BOARD_NOT_FOUND"
        | "CARD_NOT_FOUND"
        | "DISCOVERY_NOT_FOUND"
        | "BACKLOG_AUDIT_NOT_FOUND"
        | "REPO_SETUP_NOT_FOUND"
): Response =>
    Response.json({ error: { code } }, { status: HTTP_STATUS.NOT_FOUND });

async function loadDiscoveryContext(
    run: RunRecord,
    now: Date
): Promise<AgentCallContext | Response> {
    const [board, discovery] = await Promise.all([
        boardRepository.findById(run.boardId),
        run.discoveryId === null
            ? null
            : discoveryRepository.findById(run.discoveryId),
    ]);
    if (board === null) {
        return notFound("BOARD_NOT_FOUND");
    }
    if (discovery === null || discovery.boardId !== board.id) {
        return notFound("DISCOVERY_NOT_FOUND");
    }
    return { kind: "discovery", run, board, discovery, now };
}

async function loadAuditContext(
    run: RunRecord,
    now: Date
): Promise<AgentCallContext | Response> {
    const [board, audit] = await Promise.all([
        boardRepository.findById(run.boardId),
        run.auditId === null
            ? null
            : backlogAuditRepository.findById(run.auditId),
    ]);
    if (board === null) {
        return notFound("BOARD_NOT_FOUND");
    }
    if (audit === null || audit.boardId !== board.id) {
        return notFound("BACKLOG_AUDIT_NOT_FOUND");
    }
    return { kind: "audit", run, board, audit, now };
}

async function loadSetupContext(
    run: RunRecord,
    now: Date
): Promise<AgentCallContext | Response> {
    const setup =
        run.setupId === null
            ? null
            : await repoSetupRepository.findById(run.setupId);
    return setup === null
        ? notFound("REPO_SETUP_NOT_FOUND")
        : { kind: "setup", run, setup, now };
}

async function loadCardContext(
    run: RunRecord,
    now: Date
): Promise<AgentCallContext | Response> {
    const [board, card] = await Promise.all([
        boardRepository.findById(run.boardId),
        cardRepository.findById(run.cardId),
    ]);
    if (board === null) {
        return notFound("BOARD_NOT_FOUND");
    }
    if (card === null || card.boardId !== board.id) {
        return notFound("CARD_NOT_FOUND");
    }
    return { kind: "card", run, board, card, now };
}

/** The board and the card, discovery or audit a valid token's run belongs to, or the 404 that says which is gone. */
const loadRunContext = (
    run: RunRecord,
    now: Date
): Promise<AgentCallContext | Response> => {
    switch (run.kind) {
        case "discovery":
            return loadDiscoveryContext(run, now);
        case "audit":
            return loadAuditContext(run, now);
        case "setup":
            return loadSetupContext(run, now);
        default:
            return loadCardContext(run, now);
    }
};

/**
 * Agent routes are called by a Claude Code session, not by a person: no cookie, no
 * session, so the session guard does not fit. The run token proves which run is calling;
 * a missing run and a wrong secret get the same answer, so the token does not reveal
 * which run ids exist.
 */
export function requireAgentApi<TParams = Record<string, never>>(
    handler: (
        req: NextRequest,
        ctx: AgentCallContext & { params: TParams }
    ) => Promise<Response>
) {
    return withFirestoreQuota(
        async (
            req: NextRequest,
            route: { params: TParams | Promise<TParams> }
        ): Promise<Response> => {
            const parsed = parseRunToken(
                readBearer(req.headers.get("authorization"))
            );
            if (parsed === null) {
                return refuseToken("AGENT_TOKEN_INVALID");
            }
            const stored = await runRepository.findWithToken(parsed.runId);
            if (
                stored === null ||
                !matchesRunToken(parsed.secret, stored.token.tokenHash)
            ) {
                return refuseToken("AGENT_TOKEN_INVALID");
            }
            const now = new Date();
            if (isRunTokenExpired(stored.token.tokenExpiresAt, now)) {
                return refuseToken("AGENT_TOKEN_EXPIRED");
            }

            const found = await loadRunContext(stored.run, now);
            if (found instanceof Response) {
                return found;
            }
            return handler(req, { ...found, params: await route.params });
        }
    );
}
