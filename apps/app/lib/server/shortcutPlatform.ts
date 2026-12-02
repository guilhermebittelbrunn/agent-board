import { headers } from "next/headers";
import { isApplePlatform } from "@/shared/lib/shortcutPlatform";

export async function resolveIsApplePlatform(): Promise<boolean> {
    const headerStore = await headers();
    return isApplePlatform(headerStore.get("user-agent") ?? "");
}
