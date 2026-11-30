import { readFileSync } from "node:fs";

const readPort = (name: string, fallback: number) => {
    const value = Number(process.env[name]);
    return Number.isInteger(value) && value > 0 ? value : fallback;
};

// The same ports the `dev` scripts use; the variables only exist to move the suite off
// them when something else is already listening there.
const DEFAULT_APP_PORT = 3000;
const DEFAULT_API_PORT = 3002;

export const APP_PORT = readPort("E2E_APP_PORT", DEFAULT_APP_PORT);
export const API_PORT = readPort("E2E_API_PORT", DEFAULT_API_PORT);

// The API only accepts browser origins spelled with `localhost`, so the apps are
// never addressed as 127.0.0.1 even though the emulators are.
export const APP_URL = `http://localhost:${APP_PORT}`;
export const API_URL = `http://localhost:${API_PORT}`;

type EmulatorEntry = { host?: string; port?: number; enabled?: boolean };

/**
 * The emulators of an isolated stack live in the config `pnpm stack:up` generated, whose
 * path the environment names; without it the ports are the ones of `firebase.json`.
 */
const readGeneratedEmulators = (): Record<string, EmulatorEntry> | null => {
    const file = process.env.TEST_STACK_FIREBASE_CONFIG;
    if (!file) {
        return null;
    }
    return JSON.parse(readFileSync(file, "utf8")).emulators ?? {};
};

const generated = readGeneratedEmulators();

const hostOf = (key: string, fallback: string): string => {
    const entry = generated?.[key];
    return generated !== null && entry?.port
        ? `${entry.host ?? "127.0.0.1"}:${entry.port}`
        : fallback;
};

export const FIRESTORE_EMULATOR_HOST = hostOf("firestore", "127.0.0.1:8080");
export const AUTH_EMULATOR_HOST = hostOf("auth", "127.0.0.1:9099");
export const STORAGE_EMULATOR_HOST = generated
    ? hostOf("storage", "127.0.0.1:9199")
    : null;
export const EMULATOR_UI_URL =
    generated === null ? "http://127.0.0.1:4001" : null;

export type StackUrls = { app: string; api: string };

export const STACK_URLS: StackUrls = {
    app: APP_URL,
    api: API_URL,
};
