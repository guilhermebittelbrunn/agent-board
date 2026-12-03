"use client";

import type { BoardViewDTO } from "@repo/sdk/src/types";
import { useRouter } from "next/navigation";
import { useStageRunDialogStore } from "../(stores)/stageRunDialogStore";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { NewSpecDialog } from "./NewSpecDialog";

type NewSpecDialogHostProps = {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
};

/** The "New spec" dialog, opened from the header button or the Drafts column through the store. */
export function NewSpecDialogHost({
    board,
    boardsDictionary,
    cardHref,
}: NewSpecDialogHostProps) {
    const router = useRouter();
    const open = useStageRunDialogStore((state) => state.newSpecOpen);
    const setOpen = useStageRunDialogStore((state) => state.setNewSpecOpen);

    return (
        <NewSpecDialog
            board={board}
            boardsDictionary={boardsDictionary}
            onCreated={(slug) => {
                setOpen(false);
                router.push(cardHref(slug));
            }}
            onOpenChange={setOpen}
            open={open}
        />
    );
}
