/** gRPC ALREADY_EXISTS, the status Firestore uses when `create()` hits a taken id. */
const ALREADY_EXISTS = 6;
/** gRPC RESOURCE_EXHAUSTED: the project ran out of its daily quota. */
const RESOURCE_EXHAUSTED = 8;
/** gRPC FAILED_PRECONDITION: a query needs a composite index that is not deployed. */
const FAILED_PRECONDITION = 9;

const codeOf = (error: unknown): unknown =>
    (error as { code?: unknown } | null)?.code;

export function isAlreadyExistsError(error: unknown): boolean {
    return codeOf(error) === ALREADY_EXISTS;
}

/** The Admin SDK answers the gRPC number; the client SDKs spell the status as text. */
export function isFirestoreQuotaError(error: unknown): boolean {
    const code = codeOf(error);
    if (code === RESOURCE_EXHAUSTED) {
        return true;
    }
    return (
        typeof code === "string" &&
        code.toLowerCase().replace("_", "-") === "resource-exhausted"
    );
}

export function isIndexMissingError(error: unknown): boolean {
    return codeOf(error) === FAILED_PRECONDITION;
}
