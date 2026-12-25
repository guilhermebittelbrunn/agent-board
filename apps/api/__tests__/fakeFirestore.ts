type Data = Record<string, unknown>;

export type FakeWrite = {
    kind: "set" | "update" | "create" | "delete";
    path: string;
    data: Data;
    merge: boolean;
    /** `transaction`, `batch` or `direct`. */
    via: string;
};

type Filter = { field: string; op: string; value: unknown };

const valueAt = (data: Data, field: string): unknown =>
    field
        .split(".")
        .reduce<unknown>(
            (current, key) =>
                current !== null && typeof current === "object"
                    ? (current as Data)[key]
                    : undefined,
            data
        );

const comparable = (value: unknown): unknown =>
    value instanceof Date ? value.getTime() : value;

/** As Firestore's `update`: a dotted key writes one field inside a map. */
function updated(current: Data, patch: Data): Data {
    const next = { ...current };
    for (const [key, value] of Object.entries(patch)) {
        const [head = key, ...rest] = key.split(".");
        next[head] =
            rest.length === 0
                ? value
                : updated((next[head] as Data | null) ?? {}, {
                      [rest.join(".")]: value,
                  });
    }
    return next;
}

function matches(data: Data, filter: Filter): boolean {
    const left = comparable(valueAt(data, filter.field));
    const right = comparable(filter.value);
    if (filter.op === "==") {
        return (left ?? null) === (right ?? null);
    }
    if (filter.op === "<=") {
        return typeof left === "number" && typeof right === "number"
            ? left <= right
            : false;
    }
    if (filter.op === "array-contains") {
        return Array.isArray(left) && left.includes(right);
    }
    if (filter.op === ">") {
        return typeof left === "number" && typeof right === "number"
            ? left > right
            : false;
    }
    if (filter.op === "in") {
        return (
            Array.isArray(filter.value) &&
            filter.value.map(comparable).includes(left)
        );
    }
    throw new Error(`fake Firestore does not support ${filter.op}`);
}

/**
 * Just enough of the Admin Firestore surface for a repository under test: documents by path,
 * equality, `in`, `>`, `<=` and `array-contains` filters, transactions and batches applied on commit. Every read and every
 * write is recorded, so a test can count what a call costs.
 */
export function createFakeFirestore() {
    const documents = new Map<string, Data>();
    const writes: FakeWrite[] = [];
    const reads: string[] = [];
    let generatedIds = 0;
    let failQueriesWith: unknown = null;

    const apply = (write: FakeWrite) => {
        writes.push(write);
        if (write.kind === "delete") {
            documents.delete(write.path);
            return;
        }
        if (write.kind === "update" && !documents.has(write.path)) {
            throw Object.assign(new Error("5 NOT_FOUND"), { code: 5 });
        }
        const keep =
            write.kind === "update" || write.merge
                ? (documents.get(write.path) ?? {})
                : {};
        documents.set(
            write.path,
            write.kind === "update"
                ? updated(keep, write.data)
                : { ...keep, ...write.data }
        );
    };

    const snapshotOf = (path: string) => {
        const data = documents.get(path);
        const id = path.split("/")[1] ?? "";
        return {
            id,
            exists: data !== undefined,
            data: () => data,
            ref: docRef(path),
        };
    };

    function docRef(path: string) {
        return {
            path,
            id: path.split("/")[1] ?? "",
            get: () => {
                reads.push(path);
                return Promise.resolve(snapshotOf(path));
            },
            set: (data: Data, options?: { merge?: boolean }) => {
                apply({
                    kind: "set",
                    path,
                    data,
                    merge: options?.merge === true,
                    via: "direct",
                });
                return Promise.resolve();
            },
            update: (data: Data) => {
                try {
                    apply({
                        kind: "update",
                        path,
                        data,
                        merge: true,
                        via: "direct",
                    });
                } catch (error) {
                    return Promise.reject(error);
                }
                return Promise.resolve();
            },
            create: (data: Data) => {
                apply({
                    kind: "create",
                    path,
                    data,
                    merge: false,
                    via: "direct",
                });
                return Promise.resolve();
            },
            delete: () => {
                apply({
                    kind: "delete",
                    path,
                    data: {},
                    merge: false,
                    via: "direct",
                });
                return Promise.resolve();
            },
        };
    }

    type DocRef = ReturnType<typeof docRef>;

    function query(collection: string, filters: Filter[], max?: number) {
        const matching = () =>
            [...documents.keys()]
                .filter((path) => path.startsWith(`${collection}/`))
                .filter((path) =>
                    filters.every((filter) =>
                        matches(documents.get(path) ?? {}, filter)
                    )
                )
                .map((path) => snapshotOf(path));
        return {
            collection,
            where: (field: string, op: string, value: unknown) =>
                query(collection, [...filters, { field, op, value }], max),
            limit: (count: number) => query(collection, filters, count),
            /** Documents come back in insertion order: seed them already sorted. */
            orderBy: () => query(collection, filters, max),
            select: () => query(collection, filters, max),
            get: () => {
                reads.push(`${collection}?query`);
                if (failQueriesWith !== null) {
                    return Promise.reject(failQueriesWith);
                }
                const docs = matching().slice(0, max);
                return Promise.resolve({
                    docs,
                    size: docs.length,
                    empty: docs.length === 0,
                });
            },
            count: () => ({
                get: () => {
                    reads.push(`${collection}?count`);
                    return Promise.resolve({
                        data: () => ({ count: matching().length }),
                    });
                },
            }),
        };
    }

    type Query = ReturnType<typeof query>;

    const writer = (via: string, pending: FakeWrite[]) => ({
        set: (ref: DocRef, data: Data, options?: { merge?: boolean }) => {
            pending.push({
                kind: "set",
                path: ref.path,
                data,
                merge: options?.merge === true,
                via,
            });
        },
        update: (ref: DocRef, data: Data) => {
            pending.push({
                kind: "update",
                path: ref.path,
                data,
                merge: true,
                via,
            });
        },
        create: (ref: DocRef, data: Data) => {
            pending.push({
                kind: "create",
                path: ref.path,
                data,
                merge: false,
                via,
            });
        },
        delete: (ref: DocRef) => {
            pending.push({
                kind: "delete",
                path: ref.path,
                data: {},
                merge: false,
                via,
            });
        },
    });

    const db = {
        collection: (name: string) => ({
            doc: (id?: string) => {
                generatedIds += 1;
                return docRef(`${name}/${id ?? `generated-${generatedIds}`}`);
            },
            where: (field: string, op: string, value: unknown) =>
                query(name, [{ field, op, value }]),
            add: (data: Data) => {
                generatedIds += 1;
                const ref = docRef(`${name}/generated-${generatedIds}`);
                apply({
                    kind: "set",
                    path: ref.path,
                    data,
                    merge: false,
                    via: "direct",
                });
                return Promise.resolve(ref);
            },
        }),
        batch: () => {
            const pending: FakeWrite[] = [];
            return {
                ...writer("batch", pending),
                commit: () => {
                    for (const write of pending) {
                        apply(write);
                    }
                    return Promise.resolve();
                },
            };
        },
        runTransaction: async <T>(
            run: (transaction: unknown) => Promise<T>
        ): Promise<T> => {
            const pending: FakeWrite[] = [];
            const transaction = {
                ...writer("transaction", pending),
                get: (target: DocRef | Query) => target.get(),
            };
            const result = await run(transaction);
            for (const write of pending) {
                apply(write);
            }
            return result;
        },
        getAll: (...refs: DocRef[]) =>
            Promise.all(refs.map((ref) => ref.get())),
    };

    return {
        db,
        documents,
        writes,
        reads,
        seed(path: string, data: Data) {
            documents.set(path, data);
        },
        failQueries(error: unknown) {
            failQueriesWith = error;
        },
        reset() {
            documents.clear();
            writes.length = 0;
            reads.length = 0;
            failQueriesWith = null;
        },
    };
}

export type FakeFirestore = ReturnType<typeof createFakeFirestore>;
