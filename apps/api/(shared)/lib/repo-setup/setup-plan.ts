import type { SetupPlanItem } from "@repo/kanban-contract";

export function countSetupPlan(items: SetupPlanItem[]) {
    const counts = { created: 0, sections: 0, kept: 0, skills: 0 };
    for (const item of items) {
        if (item.kind === "skill") {
            counts.skills += item.status === "new" ? 1 : 0;
        } else if (item.status === "section") {
            counts.sections += 1;
        } else if (item.status === "existing" || item.status === "divergent") {
            counts.kept += 1;
        } else {
            counts.created += 1;
        }
    }
    return counts;
}
