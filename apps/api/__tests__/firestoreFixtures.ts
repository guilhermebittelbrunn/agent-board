/** What the Admin SDK rejects with once the project's daily quota is gone (gRPC 8). */
export const firestoreQuotaError = (): Error =>
    Object.assign(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded."), {
        code: 8,
    });

/** What the Admin SDK rejects with when a query needs an index that is not deployed (gRPC 9). */
export const firestoreIndexMissingError = (): Error =>
    Object.assign(
        new Error("9 FAILED_PRECONDITION: The query requires an index."),
        { code: 9 }
    );
