/**
 * Centralized, typed React Query key factory.
 *
 * Use these instead of scattered string constants so invalidation and cache
 * writes stay consistent across hooks (lists, details) and so server prefetch
 * (RSC) and client hooks share the exact same keys.
 *
 * Hierarchy enables prefix invalidation: invalidating `boards.all` clears
 * every board query; `boards.list()` clears just the list, etc.
 */
export const queryKeys = {
    account: {
        all: ["account"] as const,
        me: () => [...queryKeys.account.all, "me"] as const,
    },
    boards: {
        all: ["boards"] as const,
        list: () => [...queryKeys.boards.all, "list"] as const,
        waiting: () => [...queryKeys.boards.all, "waiting"] as const,
        detail: (id: string) =>
            [...queryKeys.boards.all, "detail", id] as const,
        repositories: () => [...queryKeys.boards.all, "repositories"] as const,
        preview: (repository: string) =>
            [...queryKeys.boards.all, "preview", repository] as const,
        setupVerify: (repository: string) =>
            [...queryKeys.boards.all, "setup-verify", repository] as const,
        setupDetection: (repository: string) =>
            [...queryKeys.boards.all, "setup-detection", repository] as const,
        setup: (id: string) => [...queryKeys.boards.all, "setup", id] as const,
        members: (id: string) =>
            [...queryKeys.boards.all, "members", id] as const,
        activity: (id: string) =>
            [...queryKeys.boards.all, "activity", id] as const,
        chatWebhook: (id: string) =>
            [...queryKeys.boards.all, "chat-webhook", id] as const,
        credentials: (id: string) =>
            [...queryKeys.boards.all, "credentials", id] as const,
        executorOptions: (id: string) =>
            [...queryKeys.boards.all, "executor-options", id] as const,
        stageEstimates: (id: string) =>
            [...queryKeys.boards.all, "stage-estimates", id] as const,
        cards: (id: string) => [...queryKeys.boards.all, "cards", id] as const,
        card: (id: string, slug: string) =>
            [...queryKeys.boards.cards(id), "detail", slug] as const,
        cardSpec: (id: string, slug: string) =>
            [...queryKeys.boards.cards(id), "spec", slug] as const,
        cardBranchChanges: (id: string, slug: string, version: string | null) =>
            [
                ...queryKeys.boards.all,
                "branchChanges",
                id,
                slug,
                version,
            ] as const,
        cardArtifact: (
            id: string,
            slug: string,
            eventId: string,
            path: string | null
        ) =>
            [
                ...queryKeys.boards.cards(id),
                "artifact",
                slug,
                eventId,
                path ?? "",
            ] as const,
        cardEvents: (id: string, slug: string) =>
            [...queryKeys.boards.cards(id), "events", slug] as const,
        cardRuns: (id: string, slug: string) =>
            [...queryKeys.boards.cards(id), "runs", slug] as const,
        cardRunSession: (id: string, slug: string, runId: string) =>
            [...queryKeys.boards.cardRuns(id, slug), runId] as const,
        /** What the screen knows of the board's cards, sent back to read only what changed. */
        cardsCursors: () => [...queryKeys.boards.all, "cardsCursor"] as const,
        cardsCursor: (id: string) =>
            [...queryKeys.boards.cardsCursors(), id] as const,
        cardCursor: (id: string, slug: string) =>
            [...queryKeys.boards.cardsCursors(), id, slug] as const,
        cycles: (id: string) =>
            [...queryKeys.boards.all, "cycles", id] as const,
        cycle: (id: string, cycleId: string) =>
            [...queryKeys.boards.cycles(id), "detail", cycleId] as const,
        backlogAudit: (id: string) =>
            [...queryKeys.boards.all, "backlogAudit", id] as const,
        metrics: (id: string, period: number, timeZone: string) =>
            [...queryKeys.boards.all, "metrics", id, period, timeZone] as const,
        discoveries: (id: string) =>
            [...queryKeys.boards.all, "discoveries", id] as const,
        discovery: (id: string, discoveryId: string) =>
            [
                ...queryKeys.boards.discoveries(id),
                "detail",
                discoveryId,
            ] as const,
    },
    notifications: {
        all: ["notifications"] as const,
        list: () => [...queryKeys.notifications.all, "list"] as const,
        unreadCount: () =>
            [...queryKeys.notifications.all, "unreadCount"] as const,
    },
    pushSubscriptions: {
        all: ["pushSubscriptions"] as const,
        list: () => [...queryKeys.pushSubscriptions.all, "list"] as const,
    },
    runners: {
        all: ["runners"] as const,
        list: () => [...queryKeys.runners.all, "list"] as const,
        queue: () => [...queryKeys.runners.all, "queue"] as const,
    },
    health: () => ["health"] as const,
} as const;
