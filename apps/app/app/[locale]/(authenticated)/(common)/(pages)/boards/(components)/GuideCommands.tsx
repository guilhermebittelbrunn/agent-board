import { TextWithCode } from "@/shared/components/ui/TextWithCode";
import type { GuideCommand, GuideItem } from "@/shared/lib/runnerGuide";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { RunnerCommandLine } from "./RunnerCommandLine";

export function OfficialPageLink({
    href,
    boardsDictionary,
}: {
    href: string;
    boardsDictionary: BoardsDictionary;
}) {
    const registerCopy = boardsDictionary.credentials.register;
    return (
        <a
            className="w-fit rounded-xs text-signal text-xs underline decoration-signal/40 underline-offset-2 outline-none hover:decoration-signal focus-visible:ring-2 focus-visible:ring-ring"
            href={href}
            rel="noopener noreferrer"
            target="_blank"
        >
            {registerCopy.officialPage}
            <span className="sr-only"> {registerCopy.opensInNewTab}</span>
        </a>
    );
}

/** Command blocks, each under the name of its terminal where the system has two. */
export function GuideCommands({
    commands,
    boardsDictionary,
}: {
    commands: GuideCommand[];
    boardsDictionary: BoardsDictionary;
}) {
    const { terminals } = boardsDictionary.credentials.register;
    return commands.map(({ command, terminal }) => (
        <div className="flex min-w-0 flex-col gap-1" key={command}>
            {terminal ? (
                <p className="font-medium text-muted-foreground text-xs">
                    {terminals[terminal]}
                </p>
            ) : null}
            <RunnerCommandLine
                boardsDictionary={boardsDictionary}
                command={command}
                multiline={command.includes("\n")}
            />
        </div>
    ));
}

export function GuideItemList<Id extends string>({
    items,
    texts,
    boardsDictionary,
}: {
    items: GuideItem<Id>[];
    texts: Record<Id, string>;
    boardsDictionary: BoardsDictionary;
}) {
    return (
        <ul className="flex min-w-0 list-disc flex-col gap-3 pl-5 text-muted-foreground">
            {items.map((item) => (
                <li key={item.id}>
                    <div className="flex min-w-0 flex-col gap-1.5">
                        <p className="text-pretty">
                            <TextWithCode>{texts[item.id]}</TextWithCode>
                        </p>
                        <GuideCommands
                            boardsDictionary={boardsDictionary}
                            commands={item.commands}
                        />
                        {item.link ? (
                            <OfficialPageLink
                                boardsDictionary={boardsDictionary}
                                href={item.link}
                            />
                        ) : null}
                    </div>
                </li>
            ))}
        </ul>
    );
}
