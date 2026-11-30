import type { BoardDTO } from "@repo/sdk/src/types";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { DiscoveryRecord } from "@/(shared)/mappers/discovery.mapper";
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

export type AgentCallContext = AgentContext | DiscoveryAgentContext;
