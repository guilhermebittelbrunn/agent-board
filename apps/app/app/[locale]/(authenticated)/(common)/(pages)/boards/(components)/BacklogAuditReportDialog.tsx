"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import type { BacklogAuditDTO, BoardRepositoryDTO } from "@repo/sdk/src/types";
import { useState } from "react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { SpecMarkdown } from "./SpecMarkdown";

type BacklogAuditReportDialogProps = {
    audit: BacklogAuditDTO;
    repository: Pick<BoardRepositoryDTO, "owner" | "name">;
    baseBranch: string;
    boardsDictionary: BoardsDictionary;
};

/** The report the agent wrote, opened from the notice. */
export function BacklogAuditReportDialog({
    audit,
    repository,
    baseBranch,
    boardsDictionary,
}: BacklogAuditReportDialogProps) {
    const [open, setOpen] = useState(false);
    const auditCopy = boardsDictionary.board.backlogAudit;

    return (
        <>
            <Button
                onClick={() => setOpen(true)}
                size="sm"
                type="button"
                variant="outline"
            >
                {auditCopy.report}
            </Button>
            <Dialog onOpenChange={setOpen} open={open}>
                <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>{auditCopy.reportTitle}</DialogTitle>
                    </DialogHeader>
                    <SpecMarkdown
                        content={audit.summary ?? ""}
                        links={{
                            owner: repository.owner,
                            name: repository.name,
                            ref: baseBranch,
                            documentPath: "",
                        }}
                    />
                </DialogContent>
            </Dialog>
        </>
    );
}
