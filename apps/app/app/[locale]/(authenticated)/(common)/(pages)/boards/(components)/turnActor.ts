import type { CardState, SpecDraftStatus } from "@repo/kanban-contract";
import type { CardTurnStatus } from "./cardTurnStatus";

export type TurnActor = "agent" | "person" | null;

const OF_TURN: Record<CardTurnStatus["kind"], TurnActor> = {
    running: "agent",
    usage_limit: "agent",
    retry: "agent",
    queued: "agent",
    waiting_runner: "agent",
    dispatch_paused: "person",
    your_turn: "person",
    failed: "person",
    pull_request_open: null,
    none: null,
};

const OF_STATE: Record<CardState, TurnActor> = {
    idle: null,
    queued: "agent",
    running: "agent",
    waiting_input: "person",
    failed: "person",
};

const OF_DRAFT: Record<SpecDraftStatus, TurnActor> = {
    writing: "agent",
    waiting: "person",
    split: "person",
    ready: "person",
    failed: "person",
    idle: null,
};

export const cardTurnActor = (kind: CardTurnStatus["kind"]) => OF_TURN[kind];
export const cardStateActor = (state: CardState) => OF_STATE[state];
export const draftTurnActor = (status: SpecDraftStatus) => OF_DRAFT[status];
