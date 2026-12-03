"use client";

import type { BoardViewDTO } from "@repo/sdk/src/types";
import { useRouter } from "next/navigation";
import { useStageRunDialogStore } from "../(stores)/stageRunDialogStore";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { NewSpecDialog } from "./NewSpecDialog";
import { useOpenDetail } from "./useOpenDetail";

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
    const { openDetail } = useOpenDetail();
    const open = useStageRunDialogStore((state) => state.newSpecOpen);
    const setOpen = useStageRunDialogStore((state) => state.setNewSpecOpen);

    // The dialog opens from the store, without a Radix trigger, so Radix sends the focus
    // to the body on close unless the opener is focused here.
    const onCloseAutoFocus = (event: Event) => {
        const opener = useStageRunDialogStore.getState().takeNewSpecOpener();
        if (opener instanceof HTMLElement && opener.isConnected) {
            event.preventDefault();
            opener.focus();
        }
    };

    return (
        <NewSpecDialog
            board={board}
            boardsDictionary={boardsDictionary}
            onCloseAutoFocus={onCloseAutoFocus}
            onCreated={(slug) => {
                setOpen(false);
                if (!openDetail({ kind: "card", slug }, cardHref(slug))) {
                    router.push(cardHref(slug));
                }
            }}
            onOpenChange={setOpen}
            open={open}
        />
    );
}
