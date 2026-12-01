import { credentialsKey } from "@/(shared)/lib/credentials/credentials-key";
import { env } from "@/env";

const TRAILING_SLASHES = /\/+$/;

/**
 * The cloud executor needs the key that opens the stored tasks and the address a session
 * calls back; without either it stays off and stages run as before.
 */
export function cloudSettings(): { key: Buffer; apiUrl: string } | null {
    const key = credentialsKey(env);
    if (!(key && env.API_PUBLIC_URL)) {
        return null;
    }
    return { key, apiUrl: env.API_PUBLIC_URL.replace(TRAILING_SLASHES, "") };
}
