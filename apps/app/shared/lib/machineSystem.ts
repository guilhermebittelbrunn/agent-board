export const MACHINE_SYSTEMS = ["macos", "linux", "windows"] as const;

export type MachineSystem = (typeof MACHINE_SYSTEMS)[number];

const MOBILE = /Android|iPhone|iPad|iPod|Mobile/;

export function machineSystemOf(userAgent: string): MachineSystem {
    // Android's user agent also says "Linux", and no phone runs the runner.
    if (MOBILE.test(userAgent)) {
        return "macos";
    }
    if (userAgent.includes("Windows NT")) {
        return "windows";
    }
    return userAgent.includes("Linux") ? "linux" : "macos";
}
