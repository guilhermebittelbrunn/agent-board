import type { BoardDTO } from "@repo/sdk/src/types";
import type { BacklogAuditRecord } from "@/(shared)/mappers/backlog-audit.mapper";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { DiscoveryRecord } from "@/(shared)/mappers/discovery.mapper";
import type { RepoSetupRecord } from "@/(shared)/mappers/repo-setup.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";

/** Who is calling: the run a valid token belongs to, with its board and card. */
export type AgentContext = {
    kind: "card";
    run: RunRecord;
    board: BoardDTO;
    card: CardRecord;
    now: Date;
};

/** A discovery run has no card: the token reaches the discovery it was issued for. */
export type DiscoveryAgentContext = {
    kind: "discovery";
    run: RunRecord;
    board: BoardDTO;
    discovery: DiscoveryRecord;
    now: Date;
};

/** An audit run has no card either: the token reaches the audit it was issued for. */
export type AuditAgentContext = {
    kind: "audit";
    run: RunRecord;
    board: BoardDTO;
    audit: BacklogAuditRecord;
    now: Date;
};

/** A setup run has no board yet: the token reaches the repository setup it was issued for. */
export type SetupAgentContext = {
    kind: "setup";
    run: RunRecord;
    setup: RepoSetupRecord;
    now: Date;
};

export type AgentCallContext =
    | AgentContext
    | DiscoveryAgentContext
    | AuditAgentContext
    | SetupAgentContext;
