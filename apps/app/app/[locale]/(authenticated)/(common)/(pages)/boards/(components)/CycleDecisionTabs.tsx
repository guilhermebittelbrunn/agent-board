"use client";

import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@repo/design-system/components/ui/tabs";
import type { BoardConfig } from "@repo/kanban-contract";
import type { CycleDecisionDTO, CycleDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CycleDecisions } from "./CycleDecisions";
import { productDecisionsOf } from "./cycleDecisionFilters";

type CycleDecisionTabsProps = {
    decisions: CycleDecisionDTO[];
    cycle: Pick<CycleDTO, "items">;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
};

export function CycleDecisionTabs({
    decisions,
    cycle,
    config,
    boardsDictionary,
}: CycleDecisionTabsProps) {
    const tabsCopy = boardsDictionary.cycles.detail.tabs;
    const shared = { decisions, cycle, config, boardsDictionary };

    return (
        <Tabs className="min-w-0 gap-0" defaultValue="decisions">
            <TabsList
                aria-label={tabsCopy.label}
                className="w-full justify-start rounded-none border-border border-b px-0"
                variant="line"
            >
                <TabsTrigger className="flex-none" value="decisions">
                    {fillMessage(tabsCopy.decisions, {
                        count: decisions.length,
                    })}
                </TabsTrigger>
                <TabsTrigger className="flex-none" value="review">
                    {fillMessage(tabsCopy.review, {
                        count: productDecisionsOf(decisions).length,
                    })}
                </TabsTrigger>
            </TabsList>
            <TabsContent className="pt-5" value="decisions">
                <CycleDecisions {...shared} hideTitle variant="all" />
            </TabsContent>
            <TabsContent className="pt-5" value="review">
                <CycleDecisions {...shared} hideTitle variant="review" />
            </TabsContent>
        </Tabs>
    );
}
