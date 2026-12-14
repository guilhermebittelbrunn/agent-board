export type AgentRefusal = {
    code: string;
    detail?: Record<string, unknown>;
};

/** The error body an agent receives: the code, and what to fix when the board can say it. */
export const agentErrorBody = ({ code, detail }: AgentRefusal) => ({
    error: detail === undefined ? { code } : { code, detail },
});
