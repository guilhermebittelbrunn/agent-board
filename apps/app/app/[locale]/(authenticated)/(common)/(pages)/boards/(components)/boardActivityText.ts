import type { BoardActivityDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { shortSha } from "./shortSha";

type ActivityCopy = BoardsDictionary["activity"];

export type BoardActivityTextContext = {
    activityCopy: ActivityCopy;
    rolesCopy: BoardsDictionary["roles"];
    /** The column a stage shows in; `null` for a stage that left board.yml. */
    columnOf: (stageKey: string) => string | null;
    /** Names of the fixed lanes and of the palette colors, for the color changes. */
    lanesCopy: Pick<
        BoardsDictionary["board"]["columns"],
        "drafts" | "tasks" | "done"
    >;
    colorNames: BoardsDictionary["board"]["columnColors"]["names"];
};

export type BoardActivityText = { headline: string; changes: string[] };

const stageList = (
    stages: { key: string; column: string }[],
    template: string
): string[] =>
    stages.length === 0
        ? []
        : [
              fillMessage(template, {
                  stages: stages.map((stage) => stage.column).join(", "),
              }),
          ];

export function describeBoardActivity(
    activity: BoardActivityDTO,
    context: BoardActivityTextContext
): BoardActivityText {
    const { activityCopy, rolesCopy, columnOf, lanesCopy, colorNames } =
        context;
    const { detail } = activity;
    const login = activity.actor.login;
    const column = (stageKey: string) => columnOf(stageKey) ?? stageKey;
    const flag = (value: boolean | null) => {
        if (value === null) {
            return activityCopy.values.fromYml;
        }
        return value ? activityCopy.values.on : activityCopy.values.off;
    };
    const columnIdName = (columnId: string) =>
        columnId.startsWith("stage:")
            ? column(columnId.slice("stage:".length))
            : (lanesCopy[columnId as keyof typeof lanesCopy] ?? columnId);
    const colorName = (value: keyof typeof colorNames | null) =>
        value === null ? activityCopy.values.automatic : colorNames[value];
    const change = (field: string, before: string, after: string): string =>
        fillMessage(activityCopy.fields.change, { field, before, after });

    if (detail === null) {
        return {
            headline: fillMessage(activityCopy.kinds.unknown, { login }),
            changes: [],
        };
    }

    switch (detail.kind) {
        case "stage_settings":
            return {
                headline: fillMessage(activityCopy.kinds.stage_settings, {
                    login,
                }),
                changes: detail.changes.map((entry) => {
                    if (entry.field === "wipLimit") {
                        const limit = (value: number | null) =>
                            value === null
                                ? activityCopy.values.noLimit
                                : String(value);
                        return change(
                            fillMessage(activityCopy.fields.wipLimit, {
                                column: column(entry.stageKey),
                            }),
                            limit(entry.before),
                            limit(entry.after)
                        );
                    }
                    if (entry.field === "color") {
                        return change(
                            fillMessage(activityCopy.fields.color, {
                                column: columnIdName(entry.columnId),
                            }),
                            colorName(entry.before),
                            colorName(entry.after)
                        );
                    }
                    return change(
                        fillMessage(activityCopy.fields.approvalGate, {
                            column: column(entry.stageKey),
                        }),
                        flag(entry.before),
                        flag(entry.after)
                    );
                }),
            };
        case "flow_settings":
            return {
                headline: fillMessage(activityCopy.kinds.flow_settings, {
                    login,
                }),
                changes: detail.changes.map((entry) => {
                    if (entry.field === "maxStageRetries") {
                        const retries = (value: number | null) =>
                            value === null
                                ? activityCopy.values.fromYml
                                : String(value);
                        return change(
                            activityCopy.fields.maxStageRetries,
                            retries(entry.before),
                            retries(entry.after)
                        );
                    }
                    return change(
                        activityCopy.fields.autoResolveConflicts,
                        flag(entry.before),
                        flag(entry.after)
                    );
                }),
            };
        case "discovery_settings":
            return {
                headline: fillMessage(
                    detail.webSearch.after
                        ? activityCopy.kinds.discovery_settings_on
                        : activityCopy.kinds.discovery_settings_off,
                    { login }
                ),
                changes: [],
            };
        case "config_reload":
            return {
                headline: fillMessage(activityCopy.kinds.config_reload, {
                    login,
                    sha: shortSha(detail.sha),
                }),
                changes: [
                    ...stageList(
                        detail.stages.added,
                        activityCopy.reload.added
                    ),
                    ...stageList(
                        detail.stages.removed,
                        activityCopy.reload.removed
                    ),
                    ...stageList(
                        detail.stages.changed,
                        activityCopy.reload.changed
                    ),
                    ...(detail.stages.moved ? [activityCopy.reload.moved] : []),
                ],
            };
        case "member_invite":
            return {
                headline: fillMessage(activityCopy.kinds.member_invite, {
                    login,
                    member: detail.login,
                    role: rolesCopy[detail.role],
                }),
                changes: [],
            };
        case "member_role":
            return {
                headline: fillMessage(activityCopy.kinds.member_role, {
                    login,
                    member: detail.login,
                    before: rolesCopy[detail.before],
                    after: rolesCopy[detail.after],
                }),
                changes: [],
            };
        case "member_remove":
            return {
                headline:
                    detail.status === "pending"
                        ? fillMessage(activityCopy.kinds.member_cancel_invite, {
                              login,
                              member: detail.login,
                          })
                        : fillMessage(activityCopy.kinds.member_remove, {
                              login,
                              member: detail.login,
                              role: rolesCopy[detail.role],
                          }),
                changes: [],
            };
        case "credential_save":
            return {
                headline: fillMessage(activityCopy.kinds.credential_save, {
                    login,
                    column: column(detail.stageKey),
                }),
                changes: [],
            };
        case "credential_remove":
            return {
                headline: fillMessage(activityCopy.kinds.credential_remove, {
                    login,
                    column: column(detail.stageKey),
                }),
                changes: [],
            };
        case "spec_discard":
            return {
                headline: fillMessage(activityCopy.kinds.spec_discard, {
                    login,
                    title: detail.title,
                }),
                changes: [],
            };
        case "dispatch_pause": {
            let template = activityCopy.kinds.dispatch_pause_stopped;
            if (detail.stoppedRuns === 0) {
                template = activityCopy.kinds.dispatch_pause;
            } else if (detail.stoppedRuns === 1) {
                template = activityCopy.kinds.dispatch_pause_stopped_one;
            }
            return {
                headline: fillMessage(template, {
                    login,
                    count: detail.stoppedRuns,
                }),
                changes: [],
            };
        }
        case "cycle_schedule":
            return {
                headline: fillMessage(
                    detail.enabled
                        ? activityCopy.kinds.cycle_schedule_on
                        : activityCopy.kinds.cycle_schedule_off,
                    { login }
                ),
                changes: [],
            };
        case "chat_webhook_save":
            return {
                headline: fillMessage(
                    activityCopy.kinds[`chat_webhook_${detail.change}`],
                    { login }
                ),
                changes: [],
            };
        case "chat_webhook_remove":
            return {
                headline: fillMessage(activityCopy.kinds.chat_webhook_remove, {
                    login,
                }),
                changes: [],
            };
        case "dispatch_resume":
            return {
                headline: fillMessage(activityCopy.kinds.dispatch_resume, {
                    login,
                }),
                changes: [],
            };
        default:
            return {
                headline: fillMessage(activityCopy.kinds.unknown, { login }),
                changes: [],
            };
    }
}
