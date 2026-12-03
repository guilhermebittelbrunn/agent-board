import {
    type BoardConfig,
    type BoardFlowSettings,
    effectiveLimits,
} from "@repo/kanban-contract";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardRulesSummaryProps = {
    config: BoardConfig;
    /** The board's own overrides; a board not created yet has none and reads `board.yml`. */
    flowSettings?: BoardFlowSettings;
    boardsDictionary: BoardsDictionary;
};

function sandboxValue(
    sandbox: BoardConfig["sandbox"],
    rulesCopy: BoardsDictionary["wizard"]["rules"]
): string {
    const extraDomains = sandbox.allowedDomains.length;
    if (!sandbox.enabled) {
        return rulesCopy.sandboxOff;
    }
    if (extraDomains === 0) {
        return rulesCopy.sandboxOnNone;
    }
    return extraDomains === 1
        ? rulesCopy.sandboxOnOne
        : fillMessage(rulesCopy.sandboxOn, { count: extraDomains });
}

export function BoardRulesSummary({
    config,
    flowSettings,
    boardsDictionary,
}: BoardRulesSummaryProps) {
    const rulesCopy = boardsDictionary.wizard.rules;
    const limits = effectiveLimits({ config, flowSettings });
    const rules = [
        { label: rulesCopy.baseBranch, value: config.baseBranch, mono: true },
        {
            label: rulesCopy.branchPattern,
            value: config.branchPattern,
            mono: true,
        },
        {
            label: rulesCopy.reworkLoops,
            value: fillMessage(rulesCopy.reworkLoopsValue, {
                count: limits.maxReworkLoops,
            }),
            mono: false,
        },
        {
            label: rulesCopy.stageRetries,
            value: fillMessage(rulesCopy.stageRetriesValue, {
                count: limits.maxStageRetries,
            }),
            mono: false,
        },
        {
            label: rulesCopy.turns,
            value: fillMessage(rulesCopy.turnsValue, {
                count: limits.maxTurnsPerStage,
            }),
            mono: false,
        },
        {
            label: rulesCopy.protectedBranches,
            value: config.protectedBranches.join(", "),
            mono: true,
        },
        {
            label: rulesCopy.setup,
            value: config.environment.setupScript ?? rulesCopy.none,
            mono: Boolean(config.environment.setupScript),
        },
        {
            label: rulesCopy.sandbox,
            value: sandboxValue(config.sandbox, rulesCopy),
            mono: false,
        },
    ];

    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-base tracking-tight">
                {rulesCopy.title}
            </h2>
            <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-3">
                {rules.map((rule) => (
                    <div
                        className="flex min-w-0 flex-col gap-1 bg-card px-4 py-3"
                        key={rule.label}
                    >
                        <dt className="text-muted-foreground text-xs">
                            {rule.label}
                        </dt>
                        <dd
                            className={
                                rule.mono
                                    ? "break-words font-mono text-[13px]"
                                    : "text-sm"
                            }
                            translate={rule.mono ? "no" : undefined}
                        >
                            {rule.value}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
