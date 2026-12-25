import type { UnpushedWork } from "@repo/kanban-contract";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type UnpushedWorkNoticeProps = {
    work: UnpushedWork;
    boardsDictionary: BoardsDictionary;
};

/** File names come from the agent's worktree, so they are drawn as text, never as markdown. */
export function UnpushedWorkNotice({
    work,
    boardsDictionary,
}: UnpushedWorkNoticeProps) {
    const copy = boardsDictionary.cardDetail.unpushedWork;
    const commits = work.state === "pending" ? work.commits : 0;
    const files = work.state === "pending" ? work.files : [];
    const hidden = work.state === "pending" ? work.fileCount - files.length : 0;

    return (
        <div className="flex flex-col gap-1 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
            <h3 className="font-medium">
                {work.state === "unchecked" ? copy.uncheckedTitle : copy.title}
            </h3>
            {work.state === "unchecked" ? <p>{copy.unchecked}</p> : null}
            {commits > 0 ? (
                <p>
                    {commits === 1
                        ? copy.commitOne
                        : fillMessage(copy.commitMany, { count: commits })}
                </p>
            ) : null}
            {files.length > 0 ? (
                <>
                    <p>{copy.files}</p>
                    <ul className="flex flex-col gap-0.5 font-mono text-xs [overflow-wrap:anywhere]">
                        {files.map((file, index) => (
                            // biome-ignore lint/suspicious/noArrayIndexKey: two names can be equal once cleaned, and the list never reorders.
                            <li key={index}>{file}</li>
                        ))}
                    </ul>
                </>
            ) : null}
            {hidden > 0 ? (
                <p>
                    {hidden === 1
                        ? copy.moreOne
                        : fillMessage(copy.moreMany, { count: hidden })}
                </p>
            ) : null}
        </div>
    );
}
