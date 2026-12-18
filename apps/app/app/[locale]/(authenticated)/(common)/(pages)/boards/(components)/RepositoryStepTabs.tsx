import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@repo/design-system/components/ui/tabs";
import type { ReactNode } from "react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { fillMessage } from "./boardConfigIssueMessage";

export type RepositoryTab = "app" | "link";

type RepositoryStepTabsProps = {
    value: RepositoryTab;
    onValueChange: (value: RepositoryTab) => void;
    appCount: number | null;
    withApp: ReactNode;
    link: ReactNode;
    boardsDictionary: BoardsDictionary;
};

export function RepositoryStepTabs({
    value,
    onValueChange,
    appCount,
    withApp,
    link,
    boardsDictionary,
}: RepositoryStepTabsProps) {
    const tabsCopy = boardsDictionary.wizard.repository.tabs;

    return (
        <Tabs
            onValueChange={(next) => onValueChange(next as RepositoryTab)}
            value={value}
        >
            <TabsList>
                <TabsTrigger value="app">
                    {appCount === null
                        ? tabsCopy.withAppNoCount
                        : fillMessage(tabsCopy.withApp, { count: appCount })}
                </TabsTrigger>
                <TabsTrigger value="link">{tabsCopy.link}</TabsTrigger>
            </TabsList>
            <TabsContent className="mt-2 flex flex-col gap-4" value="app">
                {withApp}
            </TabsContent>
            <TabsContent className="mt-2 flex flex-col gap-4" value="link">
                {link}
            </TabsContent>
        </Tabs>
    );
}
