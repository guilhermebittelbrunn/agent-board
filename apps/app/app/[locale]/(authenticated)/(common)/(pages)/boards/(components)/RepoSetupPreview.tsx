"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Card } from "@repo/design-system/components/ui/card";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@repo/design-system/components/ui/tabs";
import type { SetupPlanItem } from "@repo/kanban-contract";
import type { SetupBoardYamlResult } from "@repo/kanban-contract/board-config-yaml";
import { BoardColumnsPreview } from "./BoardColumnsPreview";
import { BoardConfigIssues } from "./BoardConfigIssues";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { RepoSetupFileList } from "./RepoSetupFileList";

type RepoSetupPreviewProps = {
    result: SetupBoardYamlResult;
    plan: SetupPlanItem[];
    boardsDictionary: BoardsDictionary;
};

type SkillItem = Extract<SetupPlanItem, { kind: "skill" }>;

function SkillGroups({
    plan,
    boardsDictionary,
}: Pick<RepoSetupPreviewProps, "plan" | "boardsDictionary">) {
    const copy = boardsDictionary.wizard.prepare.preview;
    const groupTitles = copy.skillGroups as Record<string, string>;
    const groups = new Map<string, SkillItem[]>();
    for (const item of plan) {
        if (item.kind === "skill") {
            groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
        }
    }
    if (groups.size === 0) {
        return (
            <p className="px-4 py-3 text-muted-foreground text-sm">
                {copy.skillsEmpty}
            </p>
        );
    }

    return (
        <ul className="flex flex-col divide-y">
            {[...groups].map(([group, skills]) => (
                <li className="flex flex-col gap-2 px-4 py-3" key={group}>
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="font-medium text-[13px]">
                            {groupTitles[group] ?? group}
                        </h3>
                        <span className="text-muted-foreground text-xs tabular-nums">
                            {skills.length}
                        </span>
                    </div>
                    <ul className="flex flex-wrap gap-1.5">
                        {skills.map((skill) => (
                            <li key={skill.name}>
                                <Badge
                                    title={
                                        skill.status === "existing"
                                            ? fillMessage(copy.skillExisting, {
                                                  name: skill.name,
                                              })
                                            : undefined
                                    }
                                    variant={
                                        skill.status === "existing"
                                            ? "neutral"
                                            : "outline"
                                    }
                                >
                                    <code translate="no">{skill.name}</code>
                                </Badge>
                            </li>
                        ))}
                    </ul>
                </li>
            ))}
        </ul>
    );
}

export function RepoSetupPreview({
    result,
    plan,
    boardsDictionary,
}: RepoSetupPreviewProps) {
    const copy = boardsDictionary.wizard.prepare.preview;
    const issueCount = result.ok ? 0 : result.issues.length;
    const fileCount = plan.filter((item) => item.kind === "file").length;

    return (
        <Card aria-label={copy.label} className="gap-0 p-0" role="region">
            <Tabs defaultValue="yaml">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                    <TabsList>
                        <TabsTrigger value="yaml">{copy.tabs.yaml}</TabsTrigger>
                        <TabsTrigger value="skills">
                            {copy.tabs.skills}
                        </TabsTrigger>
                        <TabsTrigger value="files">
                            {fillMessage(copy.tabs.files, {
                                count: fileCount,
                            })}
                        </TabsTrigger>
                        <TabsTrigger value="columns">
                            {copy.tabs.columns}
                        </TabsTrigger>
                    </TabsList>
                    <Badge
                        role="status"
                        variant={result.ok ? "success" : "destructive"}
                    >
                        {result.ok
                            ? copy.valid
                            : fillMessage(
                                  issueCount === 1
                                      ? copy.errorCountOne
                                      : copy.errorCountOther,
                                  { count: issueCount }
                              )}
                    </Badge>
                </div>
                <TabsContent className="m-0" value="yaml">
                    {result.ok ? (
                        <pre
                            className="max-h-[32rem] overflow-auto px-4 py-3 font-mono text-[13px] leading-5"
                            translate="no"
                        >
                            <code>{result.text}</code>
                        </pre>
                    ) : (
                        <div className="px-4 py-3">
                            <BoardConfigIssues
                                boardsDictionary={boardsDictionary}
                                issues={result.issues}
                            />
                        </div>
                    )}
                </TabsContent>
                <TabsContent className="m-0" value="skills">
                    <SkillGroups
                        boardsDictionary={boardsDictionary}
                        plan={plan}
                    />
                </TabsContent>
                <TabsContent className="m-0" value="files">
                    <RepoSetupFileList
                        boardsDictionary={boardsDictionary}
                        plan={plan}
                    />
                </TabsContent>
                <TabsContent className="m-0 p-4" value="columns">
                    <BoardColumnsPreview
                        boardsDictionary={boardsDictionary}
                        config={result.ok ? result.config : null}
                        issues={result.ok ? [] : result.issues}
                        rawStages={null}
                    />
                </TabsContent>
            </Tabs>
        </Card>
    );
}
