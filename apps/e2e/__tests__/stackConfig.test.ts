import { describe, expect, it } from "vitest";
import { buildEmulatorConfig, emulatorHosts } from "../scripts/stackConfig";

const ports = {
    app: 41_237,
    api: 41_238,
    auth: 41_231,
    firestore: 41_232,
    firestoreWebsocket: 41_233,
    storage: 41_234,
    hub: 41_235,
    logging: 41_236,
};

const base = {
    firestore: { rules: "firestore.rules", indexes: "firestore.indexes.json" },
    storage: { rules: "storage.rules" },
    emulators: { auth: { port: 9099 }, ui: { enabled: true, port: 4001 } },
};

describe("buildEmulatorConfig", () => {
    it("copies the rules and indexes of firebase.json", () => {
        const config = buildEmulatorConfig(base, ports);

        expect(config.firestore).toEqual(base.firestore);
        expect(config.storage).toEqual(base.storage);
    });

    it("moves the six emulator ports and turns the UI off", () => {
        const config = buildEmulatorConfig(base, ports) as {
            emulators: Record<string, Record<string, unknown>>;
        };

        expect(config.emulators.auth?.port).toBe(ports.auth);
        expect(config.emulators.firestore).toMatchObject({
            port: ports.firestore,
            websocketPort: ports.firestoreWebsocket,
        });
        expect(config.emulators.storage?.port).toBe(ports.storage);
        expect(config.emulators.hub?.port).toBe(ports.hub);
        expect(config.emulators.logging?.port).toBe(ports.logging);
        expect(config.emulators.ui).toEqual({ enabled: false });
        expect(config.emulators.singleProjectMode).toBe(true);
    });
});

describe("emulatorHosts", () => {
    it("addresses the emulators on the loopback", () => {
        expect(emulatorHosts(ports)).toEqual({
            auth: "127.0.0.1:41231",
            firestore: "127.0.0.1:41232",
            storage: "127.0.0.1:41234",
        });
    });
});
