/** The statuses of `specs/README.md`, in the order of a spec's life. */
export const SPEC_STATUSES = [
    "proposed",
    "approved",
    "in-progress",
    "done",
    "deferred",
    "rejected",
    "superseded",
] as const;
export type SpecStatus = (typeof SPEC_STATUSES)[number];

export const isKnownSpecStatus = (status: string): status is SpecStatus =>
    (SPEC_STATUSES as readonly string[]).includes(status);

export const isSpecDelivered = (
    status: string,
    deliveredStatus: string
): boolean => status === deliveredStatus;
