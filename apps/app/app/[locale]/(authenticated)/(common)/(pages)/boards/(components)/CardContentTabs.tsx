"use client";

import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@repo/design-system/components/ui/tabs";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useListCardEvents } from "../(hooks)/useListCardEvents";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { CardArtifacts } from "./CardArtifacts";
import { CardRuns } from "./CardRuns";
import { clearLinkedRun, linkedRunOf } from "./linkedRun";
import { RequestPanel } from "./RequestPanel";

type CardContentTabsProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    /** Content of the Task tab: the spec as the repository holds it. */
    task: ReactNode;
};

export function CardContentTabs({
    board,
    card,
    boardsDictionary,
    task,
}: CardContentTabsProps) {
    const tabsCopy = boardsDictionary.cardDetail.tabs;
    const { data: events } = useListCardEvents(board.id, card.slug);
    const linkedRunId = linkedRunOf(useSearchParams());
    const [tab, setTab] = useState("task");
    const [openRunId, setOpenRunId] = useState("");
    const shownRunId = linkedRunId ?? openRunId;
    // What the address asked for holds until the person changes something, then it leaves the address.
    const settle = (nextTab: string, nextRunId: string) => {
        setTab(nextTab);
        setOpenRunId(nextRunId);
        if (linkedRunId !== null) {
            clearLinkedRun();
        }
    };

    return (
        <Tabs
            className="min-w-0 gap-0"
            onValueChange={(next) => settle(next, shownRunId)}
            value={linkedRunId === null ? tab : "runs"}
        >
            <TabsList
                aria-label={tabsCopy.label}
                className="w-full justify-start rounded-none border-border border-b px-0"
                variant="line"
            >
                <TabsTrigger className="flex-none" value="task">
                    {tabsCopy.spec}
                </TabsTrigger>
                {card.request ? (
                    <TabsTrigger className="flex-none" value="request">
                        {tabsCopy.request}
                    </TabsTrigger>
                ) : null}
                <TabsTrigger className="flex-none" value="artifacts">
                    {tabsCopy.artifacts}
                </TabsTrigger>
                <TabsTrigger className="flex-none" value="runs">
                    {tabsCopy.runs}
                </TabsTrigger>
            </TabsList>
            <TabsContent className="pt-5" value="task">
                {task}
            </TabsContent>
            {card.request ? (
                <TabsContent className="pt-5" value="request">
                    <RequestPanel
                        boardsDictionary={boardsDictionary}
                        card={card}
                        links={{
                            owner: board.repository.owner,
                            name: board.repository.name,
                            ref: card.branch ?? board.config.baseBranch,
                            documentPath: "",
                        }}
                    />
                </TabsContent>
            ) : null}
            <TabsContent className="pt-5" value="artifacts">
                <CardArtifacts
                    boardsDictionary={boardsDictionary}
                    config={board.config}
                    events={events}
                    name={board.repository.name}
                    owner={board.repository.owner}
                />
            </TabsContent>
            <TabsContent className="pt-5" value="runs">
                <CardRuns
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                    focusRunId={linkedRunId}
                    onOpenRun={(runId) => settle("runs", runId)}
                    openRunId={shownRunId}
                />
            </TabsContent>
        </Tabs>
    );
}
