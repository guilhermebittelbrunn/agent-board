import { keys as auth } from "@repo/auth/keys";
import { keys as core } from "@repo/next-config/keys";
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

const CRON_SECRET_MIN_LENGTH = 32;

export const env = createEnv({
    extends: [auth(), core()],
    // Firestore is the API's database, reached with this service account. Unlike the
    // front-ends, the API cannot start in any useful state without it.
    server: {
        FIREBASE_ADMIN_PROJECT_ID: z.string().min(1),
        FIREBASE_ADMIN_CLIENT_EMAIL: z.string().email(),
        FIREBASE_ADMIN_PRIVATE_KEY: z.string().min(1),
        // Comma-separated list of browser origins allowed to call this API.
        // Optional on purpose: this module is validated eagerly and is imported by
        // route handlers, so requiring it here would make every build — in any
        // environment — demand a production value. Production is guarded at boot,
        // in `instrumentation.ts`.
        CORS_ORIGIN: z.string().optional(),
        // Redeclared even though `auth()` already provides it: `skipValidation` makes
        // createEnv answer with this module's own `runtimeEnv` and drop everything
        // inherited, which below is every development run — and the upload capability
        // would read as switched off on every local machine.
        FIREBASE_STORAGE_BUCKET: z.string().optional(),
        GITHUB_APP_ID: z.string().regex(/^\d+$/).optional(),
        GITHUB_APP_PRIVATE_KEY: z.string().optional(),
        GITHUB_WEBHOOK_SECRET: z.string().optional(),
        // Public slug of the GitHub App; builds the "install the App" link. Without it the
        // wizard shows the manual instruction instead of the button.
        GITHUB_APP_SLUG: z
            .string()
            .regex(/^[a-z0-9-]+$/)
            .optional(),
        // Tag of the agent-board preset (ai-tooling) used to prepare a repository, e.g. generic/v1.0.0.
        // Without it the wizard keeps asking for a ready `.kanban/board.yml`.
        BOARD_PRESET_REF: z.string().min(1).optional(),
        CREDENTIALS_ENCRYPTION_KEY: z.string().optional(),
        // Public origin of this API as a cloud session reaches it. Without it the cloud
        // executor stays off and stages run as before.
        API_PUBLIC_URL: z.url().optional(),
        // Private VAPID key (P-256 `d`, base64url, 32 bytes); the public key is derived from it.
        // Without it, push to devices stays off and the account screen hides the option.
        WEB_PUSH_VAPID_PRIVATE_KEY: z.string().optional(),
        // `sub` of the VAPID token: a mailto: or https: URL. Falls back to NEXT_PUBLIC_APP_URL.
        WEB_PUSH_SUBJECT: z.string().optional(),
        // Secret of GET /cron/cycle-schedules. Without it the route answers 503; Vercel sends it
        // as a bearer token on its own when the variable exists in the project.
        CRON_SECRET: z.string().min(CRON_SECRET_MIN_LENGTH).optional(),
    },
    // Redeclared even though `core()` already provides it: `skipValidation` makes
    // createEnv answer with this module's own `runtimeEnv` and drop everything inherited,
    // which below is every development run.
    client: {
        NEXT_PUBLIC_APP_URL: z.url().optional(),
    },
    runtimeEnv: {
        FIREBASE_ADMIN_PROJECT_ID: process.env.FIREBASE_ADMIN_PROJECT_ID,
        FIREBASE_ADMIN_CLIENT_EMAIL: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
        FIREBASE_ADMIN_PRIVATE_KEY: process.env.FIREBASE_ADMIN_PRIVATE_KEY,
        CORS_ORIGIN: process.env.CORS_ORIGIN,
        FIREBASE_STORAGE_BUCKET:
            process.env.FIREBASE_STORAGE_BUCKET ||
            process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
            undefined,
        GITHUB_APP_ID: process.env.GITHUB_APP_ID || undefined,
        GITHUB_APP_PRIVATE_KEY: process.env.GITHUB_APP_PRIVATE_KEY || undefined,
        GITHUB_WEBHOOK_SECRET: process.env.GITHUB_WEBHOOK_SECRET || undefined,
        GITHUB_APP_SLUG: process.env.GITHUB_APP_SLUG || undefined,
        BOARD_PRESET_REF: process.env.BOARD_PRESET_REF || undefined,
        CREDENTIALS_ENCRYPTION_KEY:
            process.env.CREDENTIALS_ENCRYPTION_KEY || undefined,
        API_PUBLIC_URL: process.env.API_PUBLIC_URL || undefined,
        WEB_PUSH_VAPID_PRIVATE_KEY:
            process.env.WEB_PUSH_VAPID_PRIVATE_KEY || undefined,
        WEB_PUSH_SUBJECT: process.env.WEB_PUSH_SUBJECT || undefined,
        CRON_SECRET: process.env.CRON_SECRET || undefined,
        NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    },
    skipValidation: process.env.NODE_ENV === "development",
});
