import { headers } from "next/headers";
import {
    type MachineSystem,
    machineSystemOf,
} from "@/shared/lib/machineSystem";

export async function resolveMachineSystem(): Promise<MachineSystem> {
    const headerStore = await headers();
    return machineSystemOf(headerStore.get("user-agent") ?? "");
}
