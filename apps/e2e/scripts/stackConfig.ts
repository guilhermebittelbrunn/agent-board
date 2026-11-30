import type { StackPorts } from "./stackPorts.ts";

const LOOPBACK = "127.0.0.1";

export const GENERATED_CONFIG_NAME = "firebase.test-stack.json";

type FirebaseConfig = {
    firestore?: unknown;
    storage?: unknown;
};

/**
 * The repository `firebase.json` with the emulator ports of one stack. The rules and
 * indexes are copied as they are: the CLI resolves them against the folder of the config,
 * which is the repository root for both files.
 */
export function buildEmulatorConfig(
    base: FirebaseConfig,
    ports: StackPorts
): Record<string, unknown> {
    return {
        firestore: base.firestore,
        storage: base.storage,
        emulators: {
            auth: { host: LOOPBACK, port: ports.auth },
            firestore: {
                host: LOOPBACK,
                port: ports.firestore,
                websocketPort: ports.firestoreWebsocket,
            },
            storage: { host: LOOPBACK, port: ports.storage },
            hub: { host: LOOPBACK, port: ports.hub },
            logging: { host: LOOPBACK, port: ports.logging },
            ui: { enabled: false },
            singleProjectMode: true,
        },
    };
}

export const emulatorHosts = (ports: StackPorts) => ({
    auth: `${LOOPBACK}:${ports.auth}`,
    firestore: `${LOOPBACK}:${ports.firestore}`,
    storage: `${LOOPBACK}:${ports.storage}`,
});
